import { describeWeatherCode, isSevereWeatherCode } from '@activity-forecast/shared';
import { OUTDOOR } from '../config/scoringConfig.js';
import {
  band,
  clampScore,
  combineWeighted,
  formatMeasurement,
  ramp,
  rescaleContributions,
  round,
} from './normalization.js';
import { scored } from './labels.js';
import type { ActivityScore, DayMetrics, WeightedFactor } from './types.js';

export function scoreOutdoorSightseeing(metrics: DayMetrics): ActivityScore {
  const drynessNormalized = computeDryness(metrics);
  const tempNormalized =
    metrics.apparentTemperatureMaxC === null
      ? null
      : band(metrics.apparentTemperatureMaxC, OUTDOOR.apparentTemperatureC);
  const windNormalized =
    metrics.windSpeedMaxKph === null ? null : ramp(metrics.windSpeedMaxKph, OUTDOOR.windKph);
  const sunshineFraction = computeSunshineFraction(metrics);
  const sunshineNormalized =
    sunshineFraction === null ? null : ramp(sunshineFraction, OUTDOOR.sunshineFraction);

  const factors: WeightedFactor[] = [
    {
      name: 'Dry conditions',
      weight: OUTDOOR.weights.dryness,
      normalized: drynessNormalized,
      value: formatMeasurement(metrics.precipitationMm, ' mm'),
      explanation: describeDryness(metrics),
    },
    {
      name: 'Temperature comfort',
      weight: OUTDOOR.weights.temperature,
      normalized: tempNormalized,
      value: formatMeasurement(metrics.apparentTemperatureMaxC, '°C felt'),
      explanation: describeComfort(metrics.apparentTemperatureMaxC),
    },
    {
      name: 'Wind comfort',
      weight: OUTDOOR.weights.wind,
      normalized: windNormalized,
      value: formatMeasurement(metrics.windSpeedMaxKph, ' km/h'),
      explanation:
        metrics.windSpeedMaxKph === null
          ? 'No wind data available.'
          : metrics.windSpeedMaxKph <= OUTDOOR.windKph.best
            ? 'Light wind — pleasant for walking.'
            : metrics.windSpeedMaxKph >= OUTDOOR.windKph.worst
              ? 'Strong wind that would make being outside unpleasant.'
              : 'Noticeable breeze, but manageable.',
    },
    {
      name: 'Sunshine',
      weight: OUTDOOR.weights.sunshine,
      normalized: sunshineNormalized,
      value:
        metrics.sunshineHours === null
          ? 'no data'
          : `${round(metrics.sunshineHours)} h${sunshineFraction !== null ? ` (${Math.round(sunshineFraction * 100)}% of daylight)` : ''}`,
      explanation: describeSunshine(sunshineFraction, metrics.cloudCoverPercent),
    },
  ];

  const combined = combineWeighted(factors);
  const severe = isSevereWeatherCode(metrics.weatherCode);
  const raw = combined.score;
  const final = clampScore(severe ? raw * OUTDOOR.severeWeatherMultiplier : raw);
  const adjustedFactors = severe
    ? rescaleContributions(combined.factors, raw, final)
    : combined.factors;

  const parts: string[] = [summarise(final)];
  if (severe) {
    parts.push(
      `Score reduced for severe weather (${describeWeatherCode(metrics.weatherCode).toLowerCase()}).`,
    );
  }
  if (metrics.visibilityKm !== null && metrics.visibilityKm < 5) {
    parts.push(
      `Daytime visibility is only around ${round(metrics.visibilityKm)} km, so distant views will be limited.`,
    );
  }

  return scored('OUTDOOR_SIGHTSEEING', final, parts.join(' '), adjustedFactors);
}

function computeDryness(metrics: DayMetrics): number | null {
  const { precipitationMm, precipitationHours } = metrics;
  if (precipitationMm === null && precipitationHours === null) return null;

  const parts: { value: number; weight: number }[] = [];
  if (precipitationMm !== null) {
    parts.push({
      value: ramp(precipitationMm, OUTDOOR.precipitationMm),
      weight: OUTDOOR.drynessSplit.amount,
    });
  }
  if (precipitationHours !== null) {
    parts.push({
      value: ramp(precipitationHours, OUTDOOR.precipitationHours),
      weight: OUTDOOR.drynessSplit.duration,
    });
  }
  const totalWeight = parts.reduce((s, p) => s + p.weight, 0);
  return parts.reduce((s, p) => s + p.value * p.weight, 0) / totalWeight;
}

export function computeSunshineFraction(metrics: DayMetrics): number | null {
  const { sunshineHours, daylightHours } = metrics;
  if (sunshineHours === null || daylightHours === null || daylightHours <= 0) return null;
  return Math.min(1, sunshineHours / daylightHours);
}

function describeDryness(metrics: DayMetrics): string {
  const { precipitationMm, precipitationHours } = metrics;
  if (precipitationMm === null && precipitationHours === null) {
    return 'No precipitation data available.';
  }
  const mm = precipitationMm ?? 0;
  const hours = precipitationHours;
  const duration = hours !== null && hours > 0 ? ` across about ${round(hours, 0)} h` : '';
  if (mm < 0.3) return 'Essentially dry all day.';
  if (mm < 2) return `Only ${round(mm)} mm of precipitation${duration} — easily worked around.`;
  if (mm < 8) return `${round(mm)} mm of precipitation${duration} will interrupt time outside.`;
  return `${round(mm)} mm of precipitation${duration} — a genuinely wet day.`;
}

function describeComfort(apparentC: number | null): string {
  if (apparentC === null) return 'No apparent-temperature data available.';
  if (apparentC < -8) return `Feels like ${round(apparentC)}°C — severely cold for walking around.`;
  if (apparentC < 8)
    return `Feels like ${round(apparentC)}°C — cold, and you would want proper layers.`;
  if (apparentC < 16) return `Feels like ${round(apparentC)}°C — cool but perfectly walkable.`;
  if (apparentC <= 26)
    return `Feels like ${round(apparentC)}°C — comfortable for being outside all day.`;
  if (apparentC <= 32) return `Feels like ${round(apparentC)}°C — hot; shade and water needed.`;
  return `Feels like ${round(apparentC)}°C — dangerously hot for sustained time outdoors.`;
}

function describeSunshine(fraction: number | null, cloudCover: number | null): string {
  if (fraction === null) return 'No sunshine data available.';
  const cloud =
    cloudCover !== null ? ` Average daytime cloud cover ${Math.round(cloudCover)}%.` : '';
  if (fraction >= 0.65) return `Plenty of sunshine — bright for most of the day.${cloud}`;
  if (fraction >= 0.35) return `A reasonable amount of sun between the cloud.${cloud}`;
  if (fraction >= 0.15) return `Mostly cloudy with occasional breaks.${cloud}`;
  return `Largely overcast. Still fine for sightseeing if it stays dry.${cloud}`;
}

function summarise(score: number): string {
  if (score >= 85) return 'An excellent day to be outside.';
  if (score >= 70) return 'A good day for outdoor sightseeing.';
  if (score >= 50) return 'Workable for outdoor sightseeing, with some compromises.';
  if (score >= 30) return 'Poor conditions for spending the day outdoors.';
  return 'A bad day to be outside for any length of time.';
}
