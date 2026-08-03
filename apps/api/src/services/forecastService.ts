import type {
  ActivityForecast,
  ActivityType,
  BestDay,
  ForecastDay,
  Location,
  WeatherSummary,
} from '@activity-forecast/shared';
import { ACTIVITY_TYPES, describeWeatherCode, labelForScore } from '@activity-forecast/shared';
import type { ForecastClient, ForecastResponse } from '../clients/openMeteoForecastClient.js';
import type { MarineClient, MarineResponse } from '../clients/openMeteoMarineClient.js';
import { UpstreamError } from '../clients/httpClient.js';
import { env } from '../config/env.js';
import { DAYTIME_WINDOW, RECENT_SNOWFALL_WINDOW_DAYS } from '../config/scoringConfig.js';
import { scoreDay } from '../scoring/index.js';
import { SKIING_CAVEAT } from '../scoring/skiing.js';
import { SURFING_CAVEAT } from '../scoring/surfing.js';
import type { DayMetrics, MarineAvailability, ScoringContext } from '../scoring/types.js';

export interface ForecastServiceDeps {
  forecastClient: ForecastClient;
  marineClient: MarineClient;
  now?: () => Date;
}

export function createForecastService({
  forecastClient,
  marineClient,
  now = () => new Date(),
}: ForecastServiceDeps) {
  return {
    async getActivityForecast(location: Location): Promise<ActivityForecast> {
      const { latitude, longitude } = location;

      const [forecast, marineResult] = await Promise.all([
        forecastClient.fetchForecast({ latitude, longitude }),
        marineClient.fetchMarine({ latitude, longitude }).then(
          (value) => ({ ok: true, value }) as const,
          (error: unknown) => ({ ok: false, error }) as const,
        ),
      ]);

      const marine = marineResult.ok ? marineResult.value : null;
      const marineFailure = marineResult.ok ? null : marineResult.error;

      const days = buildDayMetrics(forecast, marine);
      const availability = determineMarineAvailability(days, marineFailure, location);

      const context: ScoringContext = {
        marine: availability,
        elevationM: location.elevation ?? forecast.elevation ?? null,
      };

      const forecastDays: ForecastDay[] = days.map((metrics) => ({
        date: metrics.date,
        weatherSummary: toWeatherSummary(metrics),
        activities: scoreDay(metrics, context),
      }));

      return {
        location,
        generatedAt: now().toISOString(),
        days: forecastDays,
        assumptions: buildAssumptions(availability, context.elevationM),
        bestDays: computeBestDays(forecastDays),
      };
    },
  };
}

export type ForecastService = ReturnType<typeof createForecastService>;

function at(values: readonly (number | null)[], index: number): number | null {
  const value = values[index];
  return value === undefined ? null : value;
}

export function buildDayMetrics(
  forecast: ForecastResponse,
  marine: MarineResponse | null,
): DayMetrics[] {
  const daily = forecast.daily;
  const total = daily.time.length;

  const firstScoredIndex = Math.max(0, total - env.forecastDays);

  const hourlyByDate = aggregateHourly(forecast.hourly);
  const marineByDate = marine ? indexMarineByDate(marine) : new Map<string, MarineDay>();

  const result: DayMetrics[] = [];
  for (let i = firstScoredIndex; i < total; i += 1) {
    const date = daily.time[i]!;
    const hourly = hourlyByDate.get(date);
    const marineDay = marineByDate.get(date);

    result.push({
      date,
      weatherCode: at(daily.weather_code, i),
      temperatureMaxC: at(daily.temperature_2m_max, i),
      temperatureMinC: at(daily.temperature_2m_min, i),
      apparentTemperatureMaxC: at(daily.apparent_temperature_max, i),
      apparentTemperatureMinC: at(daily.apparent_temperature_min, i),
      precipitationMm: at(daily.precipitation_sum, i),
      precipitationHours: at(daily.precipitation_hours, i),
      rainMm: at(daily.rain_sum, i),
      snowfallCm: at(daily.snowfall_sum, i),
      recentSnowfallCm: trailingSnowfall(daily.snowfall_sum, i),
      windSpeedMaxKph: at(daily.wind_speed_10m_max, i),
      windGustMaxKph: at(daily.wind_gusts_10m_max, i),
      sunshineHours: secondsToHours(at(daily.sunshine_duration, i)),
      daylightHours: secondsToHours(at(daily.daylight_duration, i)),
      cloudCoverPercent: hourly?.cloudCover ?? null,
      visibilityKm: hourly?.visibilityKm ?? null,
      relativeHumidityPercent: hourly?.humidity ?? null,
      waveHeightM: marineDay?.waveHeightM ?? null,
      wavePeriodSeconds: marineDay?.wavePeriodSeconds ?? null,
      waveDirectionDegrees: marineDay?.waveDirectionDegrees ?? null,
      seaSurfaceTemperatureC: marineDay?.seaSurfaceTemperatureC ?? null,
    });
  }
  return result;
}

function trailingSnowfall(snowfall: readonly (number | null)[], index: number): number | null {
  const start = Math.max(0, index - (RECENT_SNOWFALL_WINDOW_DAYS - 1));
  let total = 0;
  let seen = 0;
  for (let i = start; i <= index; i += 1) {
    const value = snowfall[i];
    if (value !== null && value !== undefined) {
      total += value;
      seen += 1;
    }
  }
  return seen === 0 ? null : total;
}

function secondsToHours(seconds: number | null): number | null {
  return seconds === null ? null : seconds / 3600;
}

interface HourlyAggregate {
  cloudCover: number | null;
  visibilityKm: number | null;
  humidity: number | null;
}

export function aggregateHourly(hourly: ForecastResponse['hourly']): Map<string, HourlyAggregate> {
  const buckets = new Map<string, { cloud: number[]; visibility: number[]; humidity: number[] }>();

  hourly.time.forEach((timestamp, index) => {
    const date = timestamp.slice(0, 10);
    const hour = Number(timestamp.slice(11, 13));
    if (
      !Number.isFinite(hour) ||
      hour < DAYTIME_WINDOW.startHour ||
      hour >= DAYTIME_WINDOW.endHour
    ) {
      return;
    }
    let bucket = buckets.get(date);
    if (!bucket) {
      bucket = { cloud: [], visibility: [], humidity: [] };
      buckets.set(date, bucket);
    }
    const cloud = hourly.cloud_cover[index];
    const visibility = hourly.visibility[index];
    const humidity = hourly.relative_humidity_2m[index];
    if (cloud !== null && cloud !== undefined) bucket.cloud.push(cloud);
    if (visibility !== null && visibility !== undefined) bucket.visibility.push(visibility);
    if (humidity !== null && humidity !== undefined) bucket.humidity.push(humidity);
  });

  const result = new Map<string, HourlyAggregate>();
  for (const [date, bucket] of buckets) {
    result.set(date, {
      cloudCover: mean(bucket.cloud),
      visibilityKm: mean(bucket.visibility.map((m) => m / 1000)),
      humidity: mean(bucket.humidity),
    });
  }
  return result;
}

function mean(values: number[]): number | null {
  if (values.length === 0) return null;
  return values.reduce((a, b) => a + b, 0) / values.length;
}

interface MarineDay {
  waveHeightM: number | null;
  wavePeriodSeconds: number | null;
  waveDirectionDegrees: number | null;
  seaSurfaceTemperatureC: number | null;
}

function indexMarineByDate(marine: MarineResponse): Map<string, MarineDay> {
  const sstByDate = new Map<string, number[]>();
  if (marine.hourly) {
    marine.hourly.time.forEach((timestamp, index) => {
      const value = marine.hourly!.sea_surface_temperature[index];
      if (value === null || value === undefined) return;
      const date = timestamp.slice(0, 10);
      const list = sstByDate.get(date) ?? [];
      list.push(value);
      sstByDate.set(date, list);
    });
  }

  const result = new Map<string, MarineDay>();
  marine.daily.time.forEach((date, index) => {
    result.set(date, {
      waveHeightM: at(marine.daily.wave_height_max, index),
      wavePeriodSeconds: at(marine.daily.wave_period_max, index),
      waveDirectionDegrees: at(marine.daily.wave_direction_dominant, index),
      seaSurfaceTemperatureC: mean(sstByDate.get(date) ?? []),
    });
  });
  return result;
}

export function determineMarineAvailability(
  days: readonly DayMetrics[],
  marineFailure: unknown,
  location: Location,
): MarineAvailability {
  if (marineFailure) {
    const reason =
      marineFailure instanceof UpstreamError
        ? marineFailure.userMessage
        : 'The marine forecast service could not be reached.';
    return {
      kind: 'unavailable',
      reason: `${reason} Surf conditions are therefore not scored for this location — no score is shown rather than a misleading one.`,
    };
  }

  const hasAnyWaveData = days.some((d) => d.waveHeightM !== null || d.wavePeriodSeconds !== null);
  if (!hasAnyWaveData) {
    const place = [location.name, location.country].filter(Boolean).join(', ');
    return {
      kind: 'inland',
      reason:
        `The marine forecast returned no wave data for ${place}, which means these coordinates are ` +
        'inland or otherwise outside the ocean model grid. Surfing is marked unavailable rather ' +
        'than being given a score of zero, because "no data" and "flat ocean" are different claims.',
    };
  }

  return { kind: 'available' };
}

function toWeatherSummary(metrics: DayMetrics): WeatherSummary {
  return {
    weatherCode: metrics.weatherCode,
    weatherDescription: describeWeatherCode(metrics.weatherCode),
    minimumTemperatureC: metrics.temperatureMinC,
    maximumTemperatureC: metrics.temperatureMaxC,
    apparentMaximumTemperatureC: metrics.apparentTemperatureMaxC,
    precipitationMm: metrics.precipitationMm,
    rainMm: metrics.rainMm,
    snowfallCm: metrics.snowfallCm,
    recentSnowfallCm: metrics.recentSnowfallCm,
    maximumWindKph: metrics.windSpeedMaxKph,
    maximumWindGustKph: metrics.windGustMaxKph,
    sunshineHours: metrics.sunshineHours,
    daylightHours: metrics.daylightHours,
    cloudCoverPercent: metrics.cloudCoverPercent,
    visibilityKm: metrics.visibilityKm,
    waveHeightM: metrics.waveHeightM,
    wavePeriodSeconds: metrics.wavePeriodSeconds,
    waveDirectionDegrees: metrics.waveDirectionDegrees,
    seaSurfaceTemperatureC: metrics.seaSurfaceTemperatureC,
  };
}

export function computeBestDays(days: readonly ForecastDay[]): BestDay[] {
  return ACTIVITY_TYPES.map((activity: ActivityType): BestDay => {
    let best: { date: string; score: number } | null = null;

    for (const day of days) {
      const entry = day.activities.find((a) => a.activity === activity);
      if (!entry || !entry.available || entry.score === null) continue;
      if (best === null || entry.score > best.score) {
        best = { date: day.date, score: entry.score };
      }
    }

    if (best === null) {
      const sample = days[0]?.activities.find((a) => a.activity === activity);
      return {
        activity,
        date: null,
        score: null,
        label: 'Unavailable',
        available: false,
        reason: sample?.explanation ?? 'This activity could not be scored for this location.',
      };
    }

    return {
      activity,
      date: best.date,
      score: best.score,
      label: labelForScore(best.score),
      available: true,
      reason: `Highest score across the next ${days.length} days.`,
    };
  });
}

function buildAssumptions(marine: MarineAvailability, elevationM: number | null): string[] {
  const assumptions = [
    'Scores are transparent heuristics for comparing days against each other — decision support, not safety advice. Always check official forecasts, avalanche bulletins and local warnings before heading out.',
    "All days run from midnight to midnight in the location's own timezone, and cover today plus the next six days.",
    'Skiing and surfing are assessed for an intermediate recreational participant. Conditions rated "Excellent" here may still be unsuitable for beginners.',
    SKIING_CAVEAT,
  ];

  if (elevationM !== null) {
    assumptions.push(
      `Weather is taken at the settlement itself (about ${Math.round(elevationM)} m above sea level). Mountains above a town are colder, snowier and windier than these figures suggest.`,
    );
  }

  if (marine.kind === 'available') {
    assumptions.push(SURFING_CAVEAT);
  } else {
    assumptions.push(marine.reason);
  }

  assumptions.push(
    'Indoor sightseeing is scored as an independent model of how appealing indoor attractions are, not as the arithmetic inverse of the outdoor score — both can reasonably be high on the same day.',
    'Skiing snowfall uses the trailing three-day total (including observed past days), not a snow-base measurement.',
  );

  return assumptions;
}
