import type { ActivityType } from './activities.js';
import type { ScoreLabel } from './labels.js';

export interface Location {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
  country: string | null;
  admin1: string | null;
  timezone: string | null;
  elevation: number | null;
}

export interface ScoreFactor {
  name: string;
  value: string;
  contribution: number;
  explanation: string;
}

export interface ActivityScore {
  activity: ActivityType;
  score: number | null;
  label: ScoreLabel;
  available: boolean;
  explanation: string;
  factors: ScoreFactor[];
}

export interface WeatherSummary {
  weatherCode: number | null;
  weatherDescription: string;
  minimumTemperatureC: number | null;
  maximumTemperatureC: number | null;
  apparentMaximumTemperatureC: number | null;
  precipitationMm: number | null;
  rainMm: number | null;
  snowfallCm: number | null;
  recentSnowfallCm: number | null;
  maximumWindKph: number | null;
  maximumWindGustKph: number | null;
  sunshineHours: number | null;
  daylightHours: number | null;
  cloudCoverPercent: number | null;
  visibilityKm: number | null;
  waveHeightM: number | null;
  wavePeriodSeconds: number | null;
  waveDirectionDegrees: number | null;
  seaSurfaceTemperatureC: number | null;
}

export interface ForecastDay {
  date: string;
  weatherSummary: WeatherSummary;
  activities: ActivityScore[];
}

export interface ActivityForecast {
  location: Location;
  generatedAt: string;
  days: ForecastDay[];
  assumptions: string[];
  bestDays: BestDay[];
}

export interface BestDay {
  activity: ActivityType;
  date: string | null;
  score: number | null;
  label: ScoreLabel;
  available: boolean;
  reason: string;
}
