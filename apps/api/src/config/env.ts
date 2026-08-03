function num(value: string | undefined, fallback: number): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

export const env = {
  apiPort: num(process.env.API_PORT, 4000),
  openMeteoTimeoutMs: num(process.env.OPEN_METEO_TIMEOUT_MS, 10_000),
  geocodingUrl: process.env.OPEN_METEO_GEOCODING_URL ?? 'https://geocoding-api.open-meteo.com/v1',
  forecastUrl: process.env.OPEN_METEO_FORECAST_URL ?? 'https://api.open-meteo.com/v1',
  marineUrl: process.env.OPEN_METEO_MARINE_URL ?? 'https://marine-api.open-meteo.com/v1',
  forecastDays: 7,
  pastDays: 3,
  maxLocationResults: 5,
} as const;
