import { describeWeatherCode, isSevereWeatherCode } from '@activity-forecast/shared';
import { INDOOR } from '../config/scoringConfig.js';
import { band, clampScore, formatMeasurement, ramp, round } from './normalization.js';
import { scored } from './labels.js';
import { computeSunshineFraction } from './outdoorSightseeing.js';
import type { ActivityScore, DayMetrics, ScoreFactor } from './types.js';

export function scoreIndoorSightseeing(metrics: DayMetrics): ActivityScore {
  const severe = isSevereWeatherCode(metrics.weatherCode);

  const precipitationPush =
    metrics.precipitationMm === null ? null : ramp(metrics.precipitationMm, INDOOR.precipitationMm);

  const snowPush = metrics.snowfallCm === null ? null : ramp(metrics.snowfallCm, INDOOR.snowfallCm);
  const snowOrStormPush =
    snowPush === null ? (severe ? 1 : null) : Math.max(snowPush, severe ? 1 : 0);

  const comfort =
    metrics.apparentTemperatureMaxC === null
      ? null
      : band(metrics.apparentTemperatureMaxC, INDOOR.apparentTemperatureC);
  const thermalPush = comfort === null ? null : 1 - comfort;

  const windPush =
    metrics.windGustMaxKph === null ? null : ramp(metrics.windGustMaxKph, INDOOR.windGustKph);

  const components = [
    { key: 'precipitation', value: precipitationPush, weight: INDOOR.pushWeights.precipitation },
    { key: 'snowOrStorm', value: snowOrStormPush, weight: INDOOR.pushWeights.snowOrStorm },
    { key: 'thermalDiscomfort', value: thermalPush, weight: INDOOR.pushWeights.thermalDiscomfort },
    { key: 'wind', value: windPush, weight: INDOOR.pushWeights.wind },
  ];

  const usable = components.filter((c) => c.value !== null);
  const totalWeight = usable.reduce((s, c) => s + c.weight, 0);
  const push =
    totalWeight > 0 ? usable.reduce((s, c) => s + (c.value ?? 0) * (c.weight / totalWeight), 0) : 0;

  const dryness =
    metrics.precipitationMm === null ? 1 : ramp(metrics.precipitationMm, INDOOR.gloriousDrynessMm);
  const sunshineFraction = computeSunshineFraction(metrics);
  const sunniness =
    sunshineFraction === null
      ? INDOOR.gloriousSunshineFallback
      : Math.min(1, sunshineFraction / INDOOR.gloriousSunshineFraction);
  const glorious = (comfort ?? 0) * dryness * sunniness;

  const raw = INDOOR.base + INDOOR.pushRange * push - INDOOR.opportunityCostMax * glorious;
  const final = clampScore(raw);

  const factors: ScoreFactor[] = [
    buildFactor(
      'Base indoor appeal',
      'always available',
      INDOOR.base,
      'Museums, galleries and other indoor attractions are a reasonable plan on any day, so the score starts from a solid baseline rather than zero.',
    ),
    buildFactor(
      'Rain driving you indoors',
      formatMeasurement(metrics.precipitationMm, ' mm'),
      contributionOf(precipitationPush, INDOOR.pushWeights.precipitation, totalWeight),
      describePrecipitationPush(metrics.precipitationMm),
    ),
    buildFactor(
      'Snow or storms',
      severe
        ? describeWeatherCode(metrics.weatherCode)
        : formatMeasurement(metrics.snowfallCm, ' cm snow'),
      contributionOf(snowOrStormPush, INDOOR.pushWeights.snowOrStorm, totalWeight),
      severe
        ? `Severe weather (${describeWeatherCode(metrics.weatherCode).toLowerCase()}) strongly favours indoor plans.`
        : describeSnowPush(metrics.snowfallCm),
    ),
    buildFactor(
      'Uncomfortable temperature',
      formatMeasurement(metrics.apparentTemperatureMaxC, '°C felt'),
      contributionOf(thermalPush, INDOOR.pushWeights.thermalDiscomfort, totalWeight),
      describeThermalPush(metrics.apparentTemperatureMaxC),
    ),
    buildFactor(
      'Strong wind',
      formatMeasurement(metrics.windGustMaxKph, ' km/h gusts'),
      contributionOf(windPush, INDOOR.pushWeights.wind, totalWeight),
      describeWindPush(metrics.windGustMaxKph),
    ),
    buildFactor(
      'Missing a nice day',
      glorious > 0.05 ? `${Math.round(glorious * 100)}% pleasant` : 'not a factor',
      -round(INDOOR.opportunityCostMax * glorious, 1),
      glorious > 0.5
        ? 'It is a genuinely lovely day, so a small penalty applies for spending it inside — indoor attractions are still perfectly enjoyable.'
        : 'Little is lost by being indoors today.',
    ),
  ];

  return scored('INDOOR_SIGHTSEEING', final, summarise(final, push, severe), factors);
}

function contributionOf(value: number | null, weight: number, totalWeight: number): number {
  if (value === null || totalWeight <= 0) return 0;
  return round(value * (weight / totalWeight) * INDOOR.pushRange, 1);
}

function buildFactor(
  name: string,
  value: string,
  contribution: number,
  explanation: string,
): ScoreFactor {
  return { name, value, contribution: round(contribution, 1), explanation };
}

function describePrecipitationPush(mm: number | null): string {
  if (mm === null) return 'No precipitation data available.';
  if (mm < 0.5) return 'Dry — rain is not a reason to head indoors today.';
  if (mm < 3) return `${round(mm)} mm of rain makes indoor options mildly more appealing.`;
  if (mm < 10) return `${round(mm)} mm of rain is a solid reason to plan indoor attractions.`;
  return `${round(mm)} mm of rain — a strong reason to spend the day indoors.`;
}

function describeSnowPush(cm: number | null): string {
  if (cm === null) return 'No snowfall data available.';
  if (cm < 0.5) return 'No snow or storms to factor in.';
  if (cm < 5) return `${round(cm)} cm of snow makes getting around awkward.`;
  return `${round(cm)} cm of snow — travel will be disrupted and indoor plans make sense.`;
}

function describeThermalPush(apparentC: number | null): string {
  if (apparentC === null) return 'No apparent-temperature data available.';
  if (apparentC > 32)
    return `Feels like ${round(apparentC)}°C — heat alone is a good reason to seek air conditioning.`;
  if (apparentC < 0)
    return `Feels like ${round(apparentC)}°C — cold enough that a heated interior is very appealing.`;
  if (apparentC >= 16 && apparentC <= 26)
    return `Feels like ${round(apparentC)}°C — comfortable, so temperature is not pushing you indoors.`;
  return `Feels like ${round(apparentC)}°C — a little uncomfortable outside for long stretches.`;
}

function describeWindPush(gustKph: number | null): string {
  if (gustKph === null) return 'No wind data available.';
  if (gustKph < 30) return 'Wind is light and not a factor.';
  if (gustKph < 60)
    return `${round(gustKph)} km/h gusts make being outside noticeably less pleasant.`;
  return `${round(gustKph)} km/h gusts — genuinely unpleasant and a strong push indoors.`;
}

function summarise(score: number, push: number, severe: boolean): string {
  if (severe) return 'Severe weather makes this an excellent day for indoor attractions.';
  if (score >= 85) return 'The weather strongly favours indoor attractions today.';
  if (score >= 70) return 'A good day to plan museums and other indoor attractions.';
  if (score >= 50) {
    return push < 0.2
      ? 'Nothing about the weather forces you inside, but indoor attractions remain a perfectly good option.'
      : 'A reasonable day for indoor attractions.';
  }
  return 'Conditions are pleasant enough that most people would rather be outside — indoor attractions are still open, of course.';
}
