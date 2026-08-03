import { isSevereWeatherCode, describeWeatherCode } from '@activity-forecast/shared';
import { SKIING } from '../config/scoringConfig.js';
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

export const SKIING_CAVEAT =
  'Valley-level weather estimate only: snow base depth, resort elevation, lift status, piste ' +
  'grooming, avalanche risk and historical accumulation are not available from this data.';

export function scoreSkiing(metrics: DayMetrics, context: ScoringContext): ActivityScore {
  const { recentSnowfallCm, snowfallCm, temperatureMaxC, rainMm, windGustMaxKph, weatherCode } =
    metrics;

  if (temperatureMaxC === null && recentSnowfallCm === null) {
    return unavailable(
      'SKIING',
      'No temperature or snowfall data was returned for this day, so a skiing estimate would be guesswork.',
    );
  }

  const snowNormalized =
    recentSnowfallCm === null ? null : ramp(recentSnowfallCm, SKIING.recentSnowfallCm);
  const tempNormalized =
    temperatureMaxC === null ? null : band(temperatureMaxC, SKIING.temperatureC);
  const rainNormalized = rainMm === null ? null : ramp(rainMm, SKIING.rainMm);
  const windNormalized = windGustMaxKph === null ? null : ramp(windGustMaxKph, SKIING.windGustKph);

  const factors: WeightedFactor[] = [
    {
      name: 'Recent snowfall',
      weight: SKIING.weights.snowfall,
      normalized: snowNormalized,
      value: formatMeasurement(recentSnowfallCm, ' cm over 3 days'),
      explanation: describeSnowfall(recentSnowfallCm, snowfallCm),
    },
    {
      name: 'Temperature',
      weight: SKIING.weights.temperature,
      normalized: tempNormalized,
      value: formatMeasurement(temperatureMaxC, '°C max'),
      explanation: describeTemperature(temperatureMaxC),
    },
    {
      name: 'Low rain',
      weight: SKIING.weights.lowRain,
      normalized: rainNormalized,
      value: formatMeasurement(rainMm, ' mm'),
      explanation:
        rainMm === null
          ? 'No rain data available.'
          : rainMm < 0.5
            ? 'Essentially no rain, so the snow surface should hold up.'
            : rainMm < 4
              ? 'Some rain, which will soften the snow surface.'
              : 'Significant rain on snow — expect a heavy, slushy or icy surface.',
    },
    {
      name: 'Manageable wind',
      weight: SKIING.weights.wind,
      normalized: windNormalized,
      value: formatMeasurement(windGustMaxKph, ' km/h gusts'),
      explanation:
        windGustMaxKph === null
          ? 'No wind data available.'
          : windGustMaxKph <= SKIING.windGustKph.best
            ? 'Light gusts — lifts are unlikely to be affected by wind.'
            : windGustMaxKph >= SKIING.windGustKph.worst
              ? 'Very strong gusts — upper lifts would commonly be placed on hold.'
              : 'Moderate gusts that could affect exposed upper lifts.',
    },
  ];

  const combined = combineWeighted(factors);
  const severe = isSevereWeatherCode(weatherCode);
  const raw = combined.score;

  const noSnow =
    recentSnowfallCm !== null &&
    recentSnowfallCm < SKIING.noSnowGate.recentSnowfallCm &&
    temperatureMaxC !== null &&
    temperatureMaxC > SKIING.noSnowGate.temperatureMaxC;

  let adjusted = severe ? raw * SKIING.severeWeatherMultiplier : raw;
  if (noSnow) adjusted = Math.min(adjusted, SKIING.noSnowGate.cappedScore);

  const final = clampScore(adjusted);
  const adjustedFactors =
    final !== Math.round(raw)
      ? rescaleContributions(combined.factors, raw, final)
      : combined.factors;

  const parts: string[] = [];
  if (noSnow) {
    parts.push(
      `There has been essentially no snow in the last three days and the temperature reaches ${round(temperatureMaxC!)}°C, so the score is capped — dry, calm weather does not make a green mountain skiable.`,
    );
  } else {
    parts.push(summariseSkiing(final, recentSnowfallCm, temperatureMaxC));
  }
  if (severe) {
    parts.push(
      `Score reduced for severe weather (${describeWeatherCode(weatherCode).toLowerCase()}).`,
    );
  }
  parts.push(SKIING_CAVEAT);
  if (context.elevationM !== null) {
    parts.push(
      `Measured at the settlement's elevation of about ${Math.round(context.elevationM)} m; conditions higher up will differ.`,
    );
  }

  return scored('SKIING', final, parts.join(' '), adjustedFactors);
}

function describeSnowfall(recent: number | null, today: number | null): string {
  if (recent === null) return 'No snowfall data available.';
  const todayText =
    today !== null && today >= 0.5
      ? ` Around ${round(today)} cm is expected on the day itself.`
      : '';
  if (recent < 1) {
    return `Almost no snow has fallen in the last 3 days.${todayText} Without a snow-base measurement we cannot assume there is anything to ski on.`;
  }
  if (recent < 8)
    return `A light ${round(recent)} cm over 3 days — a thin top-up at best.${todayText}`;
  if (recent < 20) return `A useful ${round(recent)} cm over the last 3 days.${todayText}`;
  return `A substantial ${round(recent)} cm over 3 days — excellent fresh cover.${todayText}`;
}

function describeTemperature(tempC: number | null): string {
  if (tempC === null) return 'No temperature data available.';
  if (tempC > 6) return `At ${round(tempC)}°C it is far too warm; snow will be melting.`;
  if (tempC > 0) return `At ${round(tempC)}°C snow will soften through the day.`;
  if (tempC >= -8)
    return `${round(tempC)}°C is close to ideal — cold enough to hold snow, not brutal.`;
  if (tempC >= -20)
    return `${round(tempC)}°C is cold; snow holds well but exposure becomes a concern.`;
  return `${round(tempC)}°C is severely cold and unpleasant to ski in.`;
}

function summariseSkiing(score: number, recent: number | null, tempC: number | null): string {
  if (score >= 85) return 'Strong weather conditions for skiing.';
  if (score >= 70) return 'Good weather conditions for skiing.';
  if (score >= 50) return 'Workable skiing weather with some compromises.';
  if (recent !== null && recent < 1 && tempC !== null && tempC > 6) {
    return 'Warm and snowless — this does not look like skiing weather at all.';
  }
  return 'Poor weather conditions for skiing.';
}
