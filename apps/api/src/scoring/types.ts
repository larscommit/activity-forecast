import type { ActivityScore, ScoreFactor } from '@activity-forecast/shared';

export interface DayMetrics {
  readonly date: string;

  readonly weatherCode: number | null;
  readonly temperatureMaxC: number | null;
  readonly temperatureMinC: number | null;
  readonly apparentTemperatureMaxC: number | null;
  readonly apparentTemperatureMinC: number | null;

  readonly precipitationMm: number | null;
  readonly precipitationHours: number | null;
  readonly rainMm: number | null;
  readonly snowfallCm: number | null;
  readonly recentSnowfallCm: number | null;

  readonly windSpeedMaxKph: number | null;
  readonly windGustMaxKph: number | null;

  readonly sunshineHours: number | null;
  readonly daylightHours: number | null;
  readonly cloudCoverPercent: number | null;
  readonly visibilityKm: number | null;
  readonly relativeHumidityPercent: number | null;

  readonly waveHeightM: number | null;
  readonly wavePeriodSeconds: number | null;
  readonly waveDirectionDegrees: number | null;
  readonly seaSurfaceTemperatureC: number | null;
}

export type MarineAvailability =
  | { readonly kind: 'available' }
  | { readonly kind: 'inland'; readonly reason: string }
  | { readonly kind: 'unavailable'; readonly reason: string };

export interface ScoringContext {
  readonly marine: MarineAvailability;
  readonly elevationM: number | null;
}

export type { ActivityScore, ScoreFactor };

export interface WeightedFactor {
  readonly name: string;
  readonly weight: number;
  readonly normalized: number | null;
  readonly value: string;
  readonly explanation: string;
}
