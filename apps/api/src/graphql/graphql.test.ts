import { describe, expect, it } from 'vitest';
import { createSchema, createYoga } from 'graphql-yoga';
import type { ForecastClient, ForecastResponse } from '../clients/openMeteoForecastClient.js';
import type { MarineClient, MarineResponse } from '../clients/openMeteoMarineClient.js';
import type { GeocodingClient } from '../clients/openMeteoGeocodingClient.js';
import { UpstreamError } from '../clients/httpClient.js';
import { createForecastService } from '../services/forecastService.js';
import { createResolvers } from './resolvers.js';
import { typeDefs } from './schema.js';

const DATES = [
  '2026-07-29',
  '2026-07-30',
  '2026-07-31',
  '2026-08-01',
  '2026-08-02',
  '2026-08-03',
  '2026-08-04',
  '2026-08-05',
  '2026-08-06',
  '2026-08-07',
];

function hourlyTimes(dates: string[]): string[] {
  return dates.flatMap((d) =>
    Array.from({ length: 24 }, (_, h) => `${d}T${String(h).padStart(2, '0')}:00`),
  );
}

function buildForecastResponse(
  overrides: Partial<ForecastResponse['daily']> = {},
): ForecastResponse {
  const n = DATES.length;
  const fill = (value: number) => Array.from({ length: n }, () => value as number | null);
  const times = hourlyTimes(DATES);

  return {
    latitude: 43.48,
    longitude: -1.56,
    timezone: 'Europe/Paris',
    utc_offset_seconds: 7200,
    elevation: 12,
    daily: {
      time: [...DATES],
      weather_code: fill(2),
      temperature_2m_max: fill(24),
      temperature_2m_min: fill(18),
      apparent_temperature_max: fill(23),
      apparent_temperature_min: fill(17),
      precipitation_sum: fill(0),
      rain_sum: fill(0),
      snowfall_sum: fill(0),
      precipitation_hours: fill(0),
      wind_speed_10m_max: fill(12),
      wind_gusts_10m_max: fill(24),
      sunshine_duration: fill(9 * 3600),
      daylight_duration: fill(14 * 3600),
      ...overrides,
    },
    hourly: {
      time: times,
      cloud_cover: times.map(() => 35),
      visibility: times.map(() => 24000),
      relative_humidity_2m: times.map(() => 60),
    },
  };
}

function buildMarineResponse(waveHeights: (number | null)[]): MarineResponse {
  const scored = DATES.slice(3);
  const times = hourlyTimes(scored);
  return {
    latitude: 43.48,
    longitude: -1.56,
    daily: {
      time: scored,
      wave_height_max: waveHeights,
      wave_period_max: waveHeights.map((h) => (h === null ? null : 11)),
      wave_direction_dominant: waveHeights.map((h) => (h === null ? null : 300)),
    },
    hourly: {
      time: times,
      sea_surface_temperature: times.map(() => 19),
    },
  };
}

function buildApp(options: {
  forecast?: ForecastResponse;
  marine?: MarineResponse | 'fail';
  forecastClient?: ForecastClient;
  locations?: Awaited<ReturnType<GeocodingClient['search']>>;
  searchError?: Error;
}) {
  const forecastClient: ForecastClient = options.forecastClient ?? {
    fetchForecast: async () => options.forecast ?? buildForecastResponse(),
  };
  const marineClient: MarineClient = {
    fetchMarine: async () => {
      if (options.marine === 'fail') {
        throw new UpstreamError('TIMEOUT', 'timed out', 'marine forecast');
      }
      return options.marine ?? buildMarineResponse(Array.from({ length: 7 }, () => 1.5));
    },
  };
  const geocodingClient: GeocodingClient = {
    search: async () => {
      if (options.searchError) throw options.searchError;
      return options.locations ?? [];
    },
  };

  return createYoga({
    schema: createSchema({
      typeDefs,
      resolvers: createResolvers({
        geocodingClient,
        forecastService: createForecastService({ forecastClient, marineClient }),
      }),
    }),
    graphqlEndpoint: '/graphql',
    logging: false,
  });
}

interface GraphQLResult {
  data?: Record<string, unknown>;
  errors?: { message: string; extensions?: Record<string, unknown> }[];
}

async function execute(
  app: ReturnType<typeof buildApp>,
  query: string,
  variables?: Record<string, unknown>,
): Promise<GraphQLResult> {
  const response = await app.fetch('http://localhost/graphql', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ query, variables }),
  });
  return (await response.json()) as GraphQLResult;
}

const FORECAST_QUERY = `
  query Forecast($location: LocationInput!) {
    activityForecast(location: $location) {
      generatedAt
      assumptions
      location {
        name
        country
        admin1
      }
      bestDays {
        activity
        date
        score
        available
      }
      days {
        date
        weatherSummary {
          weatherDescription
          maximumTemperatureC
          waveHeightM
          recentSnowfallCm
          visibilityKm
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
          }
        }
      }
    }
  }
`;

const COASTAL_LOCATION = {
  name: 'Biarritz',
  latitude: 43.48,
  longitude: -1.56,
  country: 'France',
  admin1: 'Nouvelle-Aquitaine',
  timezone: 'Europe/Paris',
  elevation: 12,
};

async function runForecast(app: ReturnType<typeof buildApp>, location = COASTAL_LOCATION) {
  return execute(app, FORECAST_QUERY, { location });
}

describe('searchLocations', () => {
  it('returns an empty list for a blank query without calling the geocoder', async () => {
    const app = buildApp({
      searchError: new Error('geocoder should not have been called'),
    });
    const result = await execute(app, '{ searchLocations(query: "   ") { id name } }');
    expect(result.errors).toBeUndefined();
    expect(result.data?.searchLocations).toEqual([]);
  });

  it('returns matches with administrative area and country for disambiguation', async () => {
    const app = buildApp({
      locations: [
        {
          id: '1',
          name: 'Springfield',
          latitude: 39.8,
          longitude: -89.6,
          country: 'United States',
          admin1: 'Illinois',
          timezone: 'America/Chicago',
          elevation: 180,
        },
        {
          id: '2',
          name: 'Springfield',
          latitude: 37.2,
          longitude: -93.3,
          country: 'United States',
          admin1: 'Missouri',
          timezone: 'America/Chicago',
          elevation: 390,
        },
      ],
    });
    const result = await execute(
      app,
      '{ searchLocations(query: "Springfield") { id name admin1 country } }',
    );
    expect(result.errors).toBeUndefined();
    const locations = result.data?.searchLocations as { admin1: string }[];
    expect(locations).toHaveLength(2);
    expect(locations.map((l) => l.admin1)).toEqual(['Illinois', 'Missouri']);
  });

  it('maps an upstream failure to a retryable, user-readable GraphQL error', async () => {
    const app = buildApp({
      searchError: new UpstreamError('TIMEOUT', 'internal detail', 'location search'),
    });
    const result = await execute(app, '{ searchLocations(query: "Paris") { id } }');

    expect(result.errors).toBeDefined();
    expect(result.errors![0]!.message).toMatch(/did not respond in time/i);
    expect(result.errors![0]!.extensions?.code).toBe('TIMEOUT');
    expect(result.errors![0]!.extensions?.retryable).toBe(true);
    expect(result.errors![0]!.message).not.toMatch(/internal detail/);
  });
});

describe('activityForecast', () => {
  it('returns exactly seven scored days with all four activities each', async () => {
    const result = await runForecast(buildApp({}));
    expect(result.errors).toBeUndefined();

    const forecast = result.data?.activityForecast as any;
    expect(forecast.days).toHaveLength(7);
    expect(forecast.days[0].date).toBe('2026-08-01');

    for (const day of forecast.days) {
      expect(day.activities.map((a: any) => a.activity)).toEqual([
        'SKIING',
        'SURFING',
        'OUTDOOR_SIGHTSEEING',
        'INDOOR_SIGHTSEEING',
      ]);
    }
  });

  it('scores surfing when marine data is present', async () => {
    const result = await runForecast(buildApp({}));
    const forecast = result.data?.activityForecast as any;
    const surfing = forecast.days[0].activities.find((a: any) => a.activity === 'SURFING');

    expect(surfing.available).toBe(true);
    expect(surfing.score).toBeGreaterThan(0);
    expect(forecast.days[0].weatherSummary.waveHeightM).toBe(1.5);
  });

  it('marks surfing unavailable — not zero — for an inland location returning all nulls', async () => {
    const app = buildApp({
      marine: buildMarineResponse(Array.from({ length: 7 }, () => null)),
    });
    const result = await runForecast(app, { ...COASTAL_LOCATION, name: 'Chamonix' });
    const forecast = result.data?.activityForecast as any;

    for (const day of forecast.days) {
      const surfing = day.activities.find((a: any) => a.activity === 'SURFING');
      expect(surfing.available).toBe(false);
      expect(surfing.score).toBeNull();
      expect(surfing.label).toBe('Unavailable');
      expect(surfing.explanation).toMatch(/inland/i);
    }

    const best = forecast.bestDays.find((b: any) => b.activity === 'SURFING');
    expect(best.available).toBe(false);
    expect(best.date).toBeNull();
    expect(forecast.assumptions.join(' ')).toMatch(/inland/i);
  });

  it('degrades surfing to unavailable but still serves the other three when marine fails', async () => {
    const result = await runForecast(buildApp({ marine: 'fail' }));
    expect(result.errors).toBeUndefined();

    const forecast = result.data?.activityForecast as any;
    const activities = forecast.days[0].activities;
    expect(activities.find((a: any) => a.activity === 'SURFING').available).toBe(false);
    expect(activities.find((a: any) => a.activity === 'OUTDOOR_SIGHTSEEING').score).toBeGreaterThan(
      0,
    );
    expect(activities.find((a: any) => a.activity === 'INDOOR_SIGHTSEEING').score).toBeGreaterThan(
      0,
    );
  });

  it('computes the trailing three-day snowfall from the past_days padding', async () => {
    const snow = [4, 4, 4, 0, 0, 0, 0, 0, 0, 0];
    const app = buildApp({
      forecast: buildForecastResponse({ snowfall_sum: snow }),
    });
    const result = await runForecast(app);
    const forecast = result.data?.activityForecast as any;

    expect(forecast.days[0].weatherSummary.recentSnowfallCm).toBe(8);
    expect(forecast.days[1].weatherSummary.recentSnowfallCm).toBe(4);
    expect(forecast.days[2].weatherSummary.recentSnowfallCm).toBe(0);
  });

  it('aggregates hourly visibility to daytime hours and converts metres to km', async () => {
    const result = await runForecast(buildApp({}));
    const forecast = result.data?.activityForecast as any;
    expect(forecast.days[0].weatherSummary.visibilityKm).toBe(24);
  });

  it('picks the highest-scoring day per activity', async () => {
    const precipitation = [0, 0, 0, 20, 20, 0, 20, 20, 20, 20];
    const app = buildApp({
      forecast: buildForecastResponse({
        precipitation_sum: precipitation,
        rain_sum: precipitation,
        precipitation_hours: precipitation.map((p) => (p > 0 ? 10 : 0)),
      }),
    });
    const result = await runForecast(app);
    const forecast = result.data?.activityForecast as any;

    const bestOutdoor = forecast.bestDays.find((b: any) => b.activity === 'OUTDOOR_SIGHTSEEING');
    expect(bestOutdoor.date).toBe('2026-08-03');
    expect(bestOutdoor.available).toBe(true);
  });

  it('always attaches assumptions, and never strips the skiing caveat from the score itself', async () => {
    const result = await runForecast(buildApp({}));
    const forecast = result.data?.activityForecast as any;

    expect(forecast.assumptions.length).toBeGreaterThan(3);
    expect(forecast.assumptions.join(' ')).toMatch(/decision support, not safety advice/i);

    const skiing = forecast.days[0].activities.find((a: any) => a.activity === 'SKIING');
    expect(skiing.explanation).toMatch(/snow base/i);
  });

  it('exposes factor contributions that roughly reconstruct the score', async () => {
    const result = await runForecast(buildApp({}));
    const forecast = result.data?.activityForecast as any;
    const outdoor = forecast.days[0].activities.find(
      (a: any) => a.activity === 'OUTDOOR_SIGHTSEEING',
    );

    const total = outdoor.factors.reduce((s: number, f: any) => s + f.contribution, 0);
    expect(total).toBeCloseTo(outdoor.score, 0);
    expect(outdoor.factors.length).toBe(4);
    expect(outdoor.factors.every((f: any) => f.value.length > 0)).toBe(true);
  });

  it('rejects out-of-range coordinates as bad user input', async () => {
    const result = await runForecast(buildApp({}), { ...COASTAL_LOCATION, latitude: 950 });
    expect(result.errors).toBeDefined();
    expect(result.errors![0]!.extensions?.code).toBe('BAD_USER_INPUT');
  });

  it('surfaces a forecast outage as a retryable error rather than an empty forecast', async () => {
    const app = buildApp({
      forecastClient: {
        fetchForecast: async () => {
          throw new UpstreamError('NETWORK', 'boom', 'weather forecast');
        },
      },
    });
    const result = await runForecast(app);
    expect(result.errors).toBeDefined();
    expect(result.errors![0]!.extensions?.code).toBe('NETWORK');
    expect(result.errors![0]!.message).toMatch(/could not reach/i);
  });
});
