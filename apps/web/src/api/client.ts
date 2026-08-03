import { ClientError, GraphQLClient, gql } from 'graphql-request';
import type { ActivityForecast, Location } from '@activity-forecast/shared';

export const GRAPHQL_PATH = '/graphql';

export function resolveGraphqlEndpoint(origin: string): string {
  return new URL(GRAPHQL_PATH, origin).toString();
}

let cachedClient: GraphQLClient | undefined;

function getClient(): GraphQLClient {
  cachedClient ??= new GraphQLClient(resolveGraphqlEndpoint(window.location.origin));
  return cachedClient;
}

const LOCATION_FIELDS = gql`
  fragment LocationFields on Location {
    id
    name
    latitude
    longitude
    country
    admin1
    timezone
    elevation
  }
`;

const SEARCH_LOCATIONS = gql`
  ${LOCATION_FIELDS}
  query SearchLocations($query: String!) {
    searchLocations(query: $query) {
      ...LocationFields
    }
  }
`;

const ACTIVITY_FORECAST = gql`
  ${LOCATION_FIELDS}
  query ActivityForecast($location: LocationInput!) {
    activityForecast(location: $location) {
      generatedAt
      assumptions
      location {
        ...LocationFields
      }
      bestDays {
        activity
        date
        score
        label
        available
        reason
      }
      days {
        date
        weatherSummary {
          weatherCode
          weatherDescription
          minimumTemperatureC
          maximumTemperatureC
          apparentMaximumTemperatureC
          precipitationMm
          rainMm
          snowfallCm
          recentSnowfallCm
          maximumWindKph
          maximumWindGustKph
          sunshineHours
          daylightHours
          cloudCoverPercent
          visibilityKm
          waveHeightM
          wavePeriodSeconds
          waveDirectionDegrees
          seaSurfaceTemperatureC
        }
        activities {
          activity
          score
          label
          available
          explanation
          factors {
            name
            value
            contribution
            explanation
          }
        }
      }
    }
  }
`;

export interface FriendlyError {
  message: string;
  retryable: boolean;
}

export function toFriendlyError(error: unknown): FriendlyError {
  if (error instanceof ClientError) {
    const first = error.response.errors?.[0];
    if (first) {
      const extensions = first.extensions as { retryable?: boolean; code?: string } | undefined;
      return {
        message: first.message,
        retryable: extensions?.retryable ?? true,
      };
    }
    return {
      message:
        'Could not reach the forecast service. Check that the API is running on port 4000, then try again.',
      retryable: true,
    };
  }
  if (error instanceof Error) {
    return { message: error.message, retryable: true };
  }
  return { message: 'An unexpected error occurred.', retryable: true };
}

export interface LocationInput {
  name: string;
  latitude: number;
  longitude: number;
  country?: string | null;
  admin1?: string | null;
  timezone?: string | null;
  elevation?: number | null;
}

export async function searchLocations(query: string): Promise<Location[]> {
  const data = await getClient().request<{ searchLocations: Location[] }>(SEARCH_LOCATIONS, {
    query,
  });
  return data.searchLocations;
}

export async function fetchActivityForecast(location: LocationInput): Promise<ActivityForecast> {
  const data = await getClient().request<{ activityForecast: ActivityForecast }>(
    ACTIVITY_FORECAST,
    {
      location: {
        name: location.name,
        latitude: location.latitude,
        longitude: location.longitude,
        country: location.country ?? null,
        admin1: location.admin1 ?? null,
        timezone: location.timezone ?? null,
        elevation: location.elevation ?? null,
      },
    },
  );
  return data.activityForecast;
}
