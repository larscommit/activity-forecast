export interface Band {
  readonly zeroLow: number;
  readonly oneLow: number;
  readonly oneHigh: number;
  readonly zeroHigh: number;
}

export interface Ramp {
  readonly best: number;
  readonly worst: number;
}

export const SKIING = {
  weights: {
    snowfall: 0.4,
    temperature: 0.3,
    lowRain: 0.15,
    wind: 0.15,
  },
  recentSnowfallCm: { worst: 0, best: 20 } as Ramp,
  temperatureC: { zeroLow: -25, oneLow: -8, oneHigh: -1, zeroHigh: 6 } as Band,
  rainMm: { best: 0, worst: 10 } as Ramp,
  windGustKph: { best: 30, worst: 90 } as Ramp,
  severeWeatherMultiplier: 0.8,
  noSnowGate: {
    recentSnowfallCm: 1,
    temperatureMaxC: 5,
    cappedScore: 15,
  },
} as const;

export const SURFING = {
  weights: {
    waveHeight: 0.4,
    wavePeriod: 0.3,
    wind: 0.2,
    comfort: 0.1,
  },
  waveHeightM: { zeroLow: 0.3, oneLow: 1.2, oneHigh: 2.2, zeroHigh: 3.5 } as Band,
  wavePeriodSeconds: { zeroLow: 3, oneLow: 8, oneHigh: 15, zeroHigh: 22 } as Band,
  windKph: { best: 12, worst: 45 } as Ramp,
  apparentTemperatureC: { zeroLow: -5, oneLow: 12, oneHigh: 28, zeroHigh: 40 } as Band,
  comfortPrecipitationMm: { best: 0, worst: 15 } as Ramp,
  comfortSplit: { temperature: 0.6, precipitation: 0.4 },
  hazard: {
    waveHeightM: 3.5,
    windGustKph: 60,
    cappedScore: 25,
  },
  flat: {
    waveHeightM: 0.4,
    cappedScore: 20,
  },
} as const;

export const OUTDOOR = {
  weights: {
    dryness: 0.35,
    temperature: 0.3,
    wind: 0.2,
    sunshine: 0.15,
  },
  precipitationMm: { best: 0.2, worst: 8 } as Ramp,
  precipitationHours: { best: 1, worst: 8 } as Ramp,
  drynessSplit: { amount: 0.6, duration: 0.4 },
  apparentTemperatureC: { zeroLow: -8, oneLow: 16, oneHigh: 26, zeroHigh: 38 } as Band,
  windKph: { best: 18, worst: 55 } as Ramp,
  sunshineFraction: { worst: -0.2, best: 0.35 } as Ramp,
  severeWeatherMultiplier: 0.65,
} as const;

export const INDOOR = {
  base: 62,
  pushRange: 38,
  opportunityCostMax: 10,
  pushWeights: {
    precipitation: 0.35,
    snowOrStorm: 0.2,
    thermalDiscomfort: 0.25,
    wind: 0.2,
  },
  precipitationMm: { worst: 0.5, best: 10 } as Ramp,
  snowfallCm: { worst: 0.5, best: 5 } as Ramp,
  windGustKph: { worst: 30, best: 80 } as Ramp,
  apparentTemperatureC: { zeroLow: -8, oneLow: 16, oneHigh: 26, zeroHigh: 38 } as Band,
  gloriousDrynessMm: { best: 0.2, worst: 3 } as Ramp,
  gloriousSunshineFraction: 0.6,
  gloriousSunshineFallback: 0.5,
} as const;

export const SCORE_RANGE = { min: 0, max: 100 } as const;

export const DAYTIME_WINDOW = { startHour: 9, endHour: 18 } as const;

export const RECENT_SNOWFALL_WINDOW_DAYS = 3;
