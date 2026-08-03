import { z } from 'zod';
import { env } from '../config/env.js';
import { fetchJson, queryString } from './httpClient.js';

const nullableNumbers = z.array(z.number().nullable());

const ForecastResponseSchema = z.object({
  latitude: z.number(),
  longitude: z.number(),
  timezone: z.string(),
  utc_offset_seconds: z.number(),
  elevation: z.number().nullish(),
  daily: z.object({
    time: z.array(z.string()),
    weather_code: nullableNumbers,
    temperature_2m_max: nullableNumbers,
    temperature_2m_min: nullableNumbers,
    apparent_temperature_max: nullableNumbers,
    apparent_temperature_min: nullableNumbers,
    precipitation_sum: nullableNumbers,
    rain_sum: nullableNumbers,
    snowfall_sum: nullableNumbers,
    precipitation_hours: nullableNumbers,
    wind_speed_10m_max: nullableNumbers,
    wind_gusts_10m_max: nullableNumbers,
    sunshine_duration: nullableNumbers,
    daylight_duration: nullableNumbers,
  }),
  hourly: z.object({
    time: z.array(z.string()),
    cloud_cover: nullableNumbers,
    visibility: nullableNumbers,
    relative_humidity_2m: nullableNumbers,
  }),
});

export type ForecastResponse = z.infer<typeof ForecastResponseSchema>;

export interface ForecastQuery {
  latitude: number;
  longitude: number;
}

export interface ForecastClient {
  fetchForecast(query: ForecastQuery): Promise<ForecastResponse>;
}

const DAILY_FIELDS = [
  'weather_code',
  'temperature_2m_max',
  'temperature_2m_min',
  'apparent_temperature_max',
  'apparent_temperature_min',
  'precipitation_sum',
  'rain_sum',
  'snowfall_sum',
  'precipitation_hours',
  'wind_speed_10m_max',
  'wind_gusts_10m_max',
  'sunshine_duration',
  'daylight_duration',
].join(',');

const HOURLY_FIELDS = ['cloud_cover', 'visibility', 'relative_humidity_2m'].join(',');

export function createForecastClient(): ForecastClient {
  return {
    async fetchForecast({ latitude, longitude }) {
      const url = `${env.forecastUrl}/forecast?${queryString({
        latitude,
        longitude,
        daily: DAILY_FIELDS,
        hourly: HOURLY_FIELDS,
        forecast_days: env.forecastDays,
        past_days: env.pastDays,
        timezone: 'auto',
        temperature_unit: 'celsius',
        wind_speed_unit: 'kmh',
        precipitation_unit: 'mm',
      })}`;

      return fetchJson(url, ForecastResponseSchema, {
        timeoutMs: env.openMeteoTimeoutMs,
        service: 'weather forecast',
      });
    },
  };
}
