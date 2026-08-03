import { GraphQLError } from 'graphql';
import type { ActivityForecast, Location } from '@activity-forecast/shared';
import { UpstreamError } from '../clients/httpClient.js';
import type { GeocodingClient } from '../clients/openMeteoGeocodingClient.js';
import type { ForecastService } from '../services/forecastService.js';

export interface ResolverDeps {
  geocodingClient: GeocodingClient;
  forecastService: ForecastService;
}

interface LocationInput {
  name: string;
  latitude: number;
  longitude: number;
  country?: string | null;
  admin1?: string | null;
  timezone?: string | null;
  elevation?: number | null;
}

function toGraphQLError(error: unknown): GraphQLError {
  if (error instanceof UpstreamError) {
    return new GraphQLError(error.userMessage, {
      extensions: {
        code: error.code,
        service: error.service,
        retryable: error.code !== 'INVALID_RESPONSE',
      },
    });
  }
  if (error instanceof GraphQLError) return error;

  console.error('[api] unexpected error', error);
  return new GraphQLError('Something went wrong while building the forecast. Please try again.', {
    extensions: { code: 'INTERNAL_ERROR', retryable: true },
  });
}

export function createResolvers({ geocodingClient, forecastService }: ResolverDeps) {
  return {
    Query: {
      async searchLocations(_parent: unknown, args: { query: string }): Promise<Location[]> {
        const query = args.query?.trim() ?? '';
        if (query.length === 0) return [];

        try {
          return await geocodingClient.search(query);
        } catch (error) {
          throw toGraphQLError(error);
        }
      },

      async activityForecast(
        _parent: unknown,
        args: { location: LocationInput },
      ): Promise<ActivityForecast> {
        const input = args.location;

        if (!Number.isFinite(input.latitude) || Math.abs(input.latitude) > 90) {
          throw new GraphQLError('Latitude must be a number between -90 and 90.', {
            extensions: { code: 'BAD_USER_INPUT' },
          });
        }
        if (!Number.isFinite(input.longitude) || Math.abs(input.longitude) > 180) {
          throw new GraphQLError('Longitude must be a number between -180 and 180.', {
            extensions: { code: 'BAD_USER_INPUT' },
          });
        }

        const location: Location = {
          id: `${input.latitude.toFixed(4)},${input.longitude.toFixed(4)}`,
          name: input.name,
          latitude: input.latitude,
          longitude: input.longitude,
          country: input.country ?? null,
          admin1: input.admin1 ?? null,
          timezone: input.timezone ?? null,
          elevation: input.elevation ?? null,
        };

        try {
          return await forecastService.getActivityForecast(location);
        } catch (error) {
          throw toGraphQLError(error);
        }
      },
    },
  };
}
