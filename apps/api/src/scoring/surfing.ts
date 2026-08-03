import { describeWeatherCode, isThunderstormCode } from '@activity-forecast/shared';
import { SURFING } from '../config/scoringConfig.js';
import {
  band,
  clampScore,
  combineWeighted,
  formatMeasurement,
  ramp,
  rescaleContributions,
  round,
} from './normalization.js';
import { scored, unavailable } from './labels.js';
import type { ActivityScore, DayMetrics, ScoringContext, WeightedFactor } from './types.js';

export const SURFING_CAVEAT =
  'Marine conditions are sampled at the city coordinates and snapped to the nearest ocean grid ' +
  'cell, so this is a coarse regional proxy rather than a forecast for any specific break. Wind ' +
  'direction (offshore vs onshore) is not scored because beach orientation is unknown.';

export function scoreSurfing(metrics: DayMetrics, context: ScoringContext): ActivityScore {
  if (context.marine.kind !== 'available') {
    return unavailable('SURFING', context.marine.reason);
  }

  const { waveHeightM, wavePeriodSeconds, windSpeedMaxKph } = metrics;

  if (waveHeightM === null || wavePeriodSeconds === null) {
    return unavailable(
      'SURFING',
      'Marine data for this specific day is incomplete (wave height or period is missing), so no surf score is given rather than a misleading one.',
    );
  }

  const heightNormalized = band(waveHeightM, SURFING.waveHeightM);
  const periodNormalized = band(wavePeriodSeconds, SURFING.wavePeriodSeconds);
  const windNormalized = windSpeedMaxKph === null ? null : ramp(windSpeedMaxKph, SURFING.windKph);
  const comfortNormalized = computeComfort(metrics);

  const factors: WeightedFactor[] = [
    {
      name: 'Wave height',
      weight: SURFING.weights.waveHeight,
      normalized: heightNormalized,
      value: formatMeasurement(waveHeightM, ' m'),
      explanation: describeWaveHeight(waveHeightM),
    },
    {
      name: 'Wave period',
      weight: SURFING.weights.wavePeriod,
      normalized: periodNormalized,
      value: formatMeasurement(wavePeriodSeconds, ' s'),
      explanation: describeWavePeriod(wavePeriodSeconds),
    },
    {
      name: 'Wind',
      weight: SURFING.weights.wind,
      normalized: windNormalized,
      value: formatMeasurement(windSpeedMaxKph, ' km/h'),
      explanation:
        windSpeedMaxKph === null
          ? 'No wind data available.'
          : windSpeedMaxKph <= SURFING.windKph.best
            ? 'Light wind should leave a clean, well-shaped face.'
            : windSpeedMaxKph >= SURFING.windKph.worst
              ? 'Strong wind — expect the surface to be blown out and choppy.'
              : 'Moderate wind will add some chop to the face.',
    },
    {
      name: 'Weather comfort',
      weight: SURFING.weights.comfort,
      normalized: comfortNormalized,
      value: formatMeasurement(metrics.apparentTemperatureMaxC, '°C felt'),
      explanation: describeComfort(metrics),
    },
  ];

  const combined = combineWeighted(factors);
  const raw = combined.score;

  const hazards = collectHazards(metrics);
  const tooFlat = waveHeightM < SURFING.flat.waveHeightM;

  let capped = raw;
  if (hazards.length > 0) capped = Math.min(capped, SURFING.hazard.cappedScore);
  if (tooFlat) capped = Math.min(capped, SURFING.flat.cappedScore);

  const final = clampScore(capped);
  const adjustedFactors =
    final !== Math.round(raw)
      ? rescaleContributions(combined.factors, raw, final)
      : combined.factors;

  const parts: string[] = [];
  if (hazards.length > 0) {
    parts.push(
      `Conditions look hazardous for a recreational surfer: ${hazards.join('; ')}. Score capped at ${SURFING.hazard.cappedScore}.`,
    );
  } else if (tooFlat) {
    parts.push(
      `At ${round(waveHeightM)} m there is effectively nothing to ride, so the score is capped regardless of how clean the wind and swell period look.`,
    );
  } else {
    parts.push(summariseSurfing(final, waveHeightM, wavePeriodSeconds));
  }
  parts.push('Assessed for an intermediate recreational surfer.');
  parts.push(SURFING_CAVEAT);

  return scored('SURFING', final, parts.join(' '), adjustedFactors);
}

function computeComfort(metrics: DayMetrics): number | null {
  const { apparentTemperatureMaxC, precipitationMm } = metrics;
  if (apparentTemperatureMaxC === null && precipitationMm === null) return null;

  const parts: { value: number; weight: number }[] = [];
  if (apparentTemperatureMaxC !== null) {
    parts.push({
      value: band(apparentTemperatureMaxC, SURFING.apparentTemperatureC),
      weight: SURFING.comfortSplit.temperature,
    });
  }
  if (precipitationMm !== null) {
    parts.push({
      value: ramp(precipitationMm, SURFING.comfortPrecipitationMm),
      weight: SURFING.comfortSplit.precipitation,
    });
  }
  const totalWeight = parts.reduce((s, p) => s + p.weight, 0);
  return parts.reduce((s, p) => s + p.value * p.weight, 0) / totalWeight;
}

function collectHazards(metrics: DayMetrics): string[] {
  const hazards: string[] = [];
  if (metrics.waveHeightM !== null && metrics.waveHeightM > SURFING.hazard.waveHeightM) {
    hazards.push(`waves of ${round(metrics.waveHeightM)} m are beyond intermediate ability`);
  }
  if (metrics.windGustMaxKph !== null && metrics.windGustMaxKph > SURFING.hazard.windGustKph) {
    hazards.push(`gusts of ${round(metrics.windGustMaxKph)} km/h`);
  }
  if (isThunderstormCode(metrics.weatherCode)) {
    hazards.push(`${describeWeatherCode(metrics.weatherCode).toLowerCase()} forecast`);
  }
  return hazards;
}

function describeWaveHeight(heightM: number): string {
  if (heightM < 0.4) return `${round(heightM)} m is essentially flat — not worth paddling out.`;
  if (heightM < 1.0)
    return `${round(heightM)} m is small but rideable, best suited to a longboard.`;
  if (heightM <= 2.0) return `${round(heightM)} m sits right in the intermediate sweet spot.`;
  if (heightM <= 3.5)
    return `${round(heightM)} m is large and demanding for an intermediate surfer.`;
  return `${round(heightM)} m is dangerously large for recreational surfing.`;
}

function describeWavePeriod(periodSeconds: number): string {
  if (periodSeconds < 6) {
    return `${round(periodSeconds)} s indicates short-period wind slop — disorganised and weak.`;
  }
  if (periodSeconds < 8) return `${round(periodSeconds)} s is a moderate, somewhat mixed swell.`;
  if (periodSeconds <= 15) {
    return `${round(periodSeconds)} s is clean groundswell — well-organised and powerful.`;
  }
  return `${round(periodSeconds)} s is a very long-period swell; powerful but often inconsistent.`;
}

function describeComfort(metrics: DayMetrics): string {
  const { apparentTemperatureMaxC, precipitationMm, seaSurfaceTemperatureC } = metrics;
  if (apparentTemperatureMaxC === null && precipitationMm === null) {
    return 'No comfort data available.';
  }
  const bits: string[] = [];
  if (apparentTemperatureMaxC !== null) {
    bits.push(`feels like ${round(apparentTemperatureMaxC)}°C in the air`);
  }
  if (seaSurfaceTemperatureC !== null) {
    bits.push(`sea around ${round(seaSurfaceTemperatureC)}°C`);
  }
  if (precipitationMm !== null && precipitationMm >= 1) {
    bits.push(`${round(precipitationMm)} mm of precipitation`);
  }
  return bits.length > 0
    ? `Out of the water: ${bits.join(', ')}.`
    : 'Comfortable enough out of the water.';
}

function summariseSurfing(score: number, heightM: number, periodSeconds: number): string {
  if (score >= 85) return 'Excellent recreational surf conditions.';
  if (score >= 70) return 'Good, rideable surf.';
  if (score >= 50) return 'Surfable, but with clear compromises.';
  if (heightM < 0.5) return 'Too small to surf — the ocean is effectively flat.';
  if (periodSeconds < 6) return 'Weak, disorganised swell; poor quality surf.';
  return 'Poor surf conditions.';
}
