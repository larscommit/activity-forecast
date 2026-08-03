import { z } from 'zod';
import { env } from '../config/env.js';
import { fetchJson, queryString } from './httpClient.js';

const nullableNumbers = z.array(z.number().nullable());

const MarineResponseSchema = z.object({
  latitude: z.number(),
  longitude: z.number(),
  daily: z.object({
    time: z.array(z.string()),
    wave_height_max: nullableNumbers,
    wave_period_max: nullableNumbers,
    wave_direction_dominant: nullableNumbers,
  }),
  hourly: z
    .object({
      time: z.array(z.string()),
      sea_surface_temperature: nullableNumbers,
    })
    .optional(),
});

export type MarineResponse = z.infer<typeof MarineResponseSchema>;

export interface MarineClient {
  fetchMarine(query: { latitude: number; longitude: number }): Promise<MarineResponse>;
}

export function createMarineClient(): MarineClient {
  return {
    async fetchMarine({ latitude, longitude }) {
      const url = `${env.marineUrl}/marine?${queryString({
        latitude,
        longitude,
        daily: 'wave_height_max,wave_period_max,wave_direction_dominant',
        hourly: 'sea_surface_temperature',
        forecast_days: env.forecastDays,
        timezone: 'auto',
      })}`;

      return fetchJson(url, MarineResponseSchema, {
        timeoutMs: env.openMeteoTimeoutMs,
        service: 'marine forecast',
      });
    },
  };
}
