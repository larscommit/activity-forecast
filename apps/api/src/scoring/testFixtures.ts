import type { DayMetrics, ScoringContext } from './types.js';

export const BASELINE: DayMetrics = {
  date: '2026-08-01',
  weatherCode: 2,
  temperatureMaxC: 18,
  temperatureMinC: 10,
  apparentTemperatureMaxC: 18,
  apparentTemperatureMinC: 10,
  precipitationMm: 0,
  precipitationHours: 0,
  rainMm: 0,
  snowfallCm: 0,
  recentSnowfallCm: 0,
  windSpeedMaxKph: 10,
  windGustMaxKph: 20,
  sunshineHours: 7,
  daylightHours: 14,
  cloudCoverPercent: 40,
  visibilityKm: 24,
  relativeHumidityPercent: 60,
  waveHeightM: null,
  wavePeriodSeconds: null,
  waveDirectionDegrees: null,
  seaSurfaceTemperatureC: null,
};

export function metrics(overrides: Partial<DayMetrics> = {}): DayMetrics {
  return { ...BASELINE, ...overrides };
}

export const MARINE_AVAILABLE: ScoringContext = {
  marine: { kind: 'available' },
  elevationM: 10,
};

export const MARINE_INLAND: ScoringContext = {
  marine: {
    kind: 'inland',
    reason:
      'This location appears to be inland — the marine forecast returned no wave data for these coordinates.',
  },
  elevationM: 500,
};
