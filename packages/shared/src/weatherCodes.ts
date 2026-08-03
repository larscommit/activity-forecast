const WMO_DESCRIPTIONS: Record<number, string> = {
  0: 'Clear sky',
  1: 'Mainly clear',
  2: 'Partly cloudy',
  3: 'Overcast',
  45: 'Fog',
  48: 'Depositing rime fog',
  51: 'Light drizzle',
  53: 'Moderate drizzle',
  55: 'Dense drizzle',
  56: 'Light freezing drizzle',
  57: 'Dense freezing drizzle',
  61: 'Slight rain',
  63: 'Moderate rain',
  65: 'Heavy rain',
  66: 'Light freezing rain',
  67: 'Heavy freezing rain',
  71: 'Slight snowfall',
  73: 'Moderate snowfall',
  75: 'Heavy snowfall',
  77: 'Snow grains',
  80: 'Slight rain showers',
  81: 'Moderate rain showers',
  82: 'Violent rain showers',
  85: 'Slight snow showers',
  86: 'Heavy snow showers',
  95: 'Thunderstorm',
  96: 'Thunderstorm with slight hail',
  99: 'Thunderstorm with heavy hail',
};

export function describeWeatherCode(code: number | null | undefined): string {
  if (code === null || code === undefined) return 'Unknown conditions';
  return WMO_DESCRIPTIONS[code] ?? `Weather code ${code}`;
}

export const SEVERE_WEATHER_CODES: readonly number[] = [
  65, // heavy rain
  67, // heavy freezing rain
  75, // heavy snowfall
  82, // violent rain showers
  86, // heavy snow showers
  95, // thunderstorm
  96, // thunderstorm with slight hail
  99, // thunderstorm with heavy hail
];

export function isSevereWeatherCode(code: number | null | undefined): boolean {
  return code !== null && code !== undefined && SEVERE_WEATHER_CODES.includes(code);
}

export function isThunderstormCode(code: number | null | undefined): boolean {
  return code === 95 || code === 96 || code === 99;
}
