import { z } from 'zod';
import type { Location } from '@activity-forecast/shared';
import { env } from '../config/env.js';
import { fetchJson, queryString } from './httpClient.js';

const GeocodingResultSchema = z.object({
  id: z.number(),
  name: z.string(),
  latitude: z.number(),
  longitude: z.number(),
  elevation: z.number().nullish(),
  country: z.string().nullish(),
  admin1: z.string().nullish(),
  timezone: z.string().nullish(),
});

const GeocodingResponseSchema = z.object({
  results: z.array(GeocodingResultSchema).optional(),
});

export interface GeocodingClient {
  search(query: string, limit?: number): Promise<Location[]>;
}

export function createGeocodingClient(): GeocodingClient {
  return {
    async search(query, limit = env.maxLocationResults) {
      const trimmed = query.trim();
      if (trimmed.length === 0) return [];

      const url = `${env.geocodingUrl}/search?${queryString({
        name: trimmed,
        count: limit,
        language: 'en',
        format: 'json',
      })}`;

      const data = await fetchJson(url, GeocodingResponseSchema, {
        timeoutMs: env.openMeteoTimeoutMs,
        service: 'location search',
      });

      return (data.results ?? []).map((r) => ({
        id: String(r.id),
        name: r.name,
        latitude: r.latitude,
        longitude: r.longitude,
        country: r.country ?? null,
        admin1: r.admin1 ?? null,
        timezone: r.timezone ?? null,
        elevation: r.elevation ?? null,
      }));
    },
  };
}
