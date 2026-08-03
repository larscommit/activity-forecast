import { describe, expect, it } from 'vitest';
import { labelForScore, SCORE_BANDS } from '@activity-forecast/shared';
import { INDOOR, OUTDOOR, SKIING, SURFING } from '../config/scoringConfig.js';
import { band, clampScore, combineWeighted, ramp } from './normalization.js';
import { scoreDay } from './index.js';
import { scoreSkiing } from './skiing.js';
import { scoreSurfing } from './surfing.js';
import { scoreOutdoorSightseeing } from './outdoorSightseeing.js';
import { scoreIndoorSightseeing } from './indoorSightseeing.js';
import { MARINE_AVAILABLE, MARINE_INLAND, metrics } from './testFixtures.js';

describe('normalization primitives', () => {
  it('band() gives full credit inside the plateau and zero outside the shoulders', () => {
    const b = { zeroLow: 0, oneLow: 10, oneHigh: 20, zeroHigh: 30 };
    expect(band(15, b)).toBe(1);
    expect(band(10, b)).toBe(1);
    expect(band(20, b)).toBe(1);
    expect(band(0, b)).toBe(0);
    expect(band(30, b)).toBe(0);
    expect(band(-5, b)).toBe(0);
    expect(band(100, b)).toBe(0);
    expect(band(5, b)).toBeCloseTo(0.5);
    expect(band(25, b)).toBeCloseTo(0.5);
  });

  it('ramp() works in both directions', () => {
    expect(ramp(0, { best: 0, worst: 10 })).toBe(1);
    expect(ramp(10, { best: 0, worst: 10 })).toBe(0);
    expect(ramp(5, { best: 0, worst: 10 })).toBeCloseTo(0.5);

    expect(ramp(20, { worst: 0, best: 20 })).toBe(1);
    expect(ramp(0, { worst: 0, best: 20 })).toBe(0);
  });

  it('clampScore() constrains every value to 0..100', () => {
    expect(clampScore(-40)).toBe(0);
    expect(clampScore(0)).toBe(0);
    expect(clampScore(55.4)).toBe(55);
    expect(clampScore(100)).toBe(100);
    expect(clampScore(9999)).toBe(100);
    expect(clampScore(Number.NaN)).toBe(0);
  });

  it('renormalises weights when a measurement is missing rather than scoring it as zero', () => {
    const withAll = combineWeighted([
      { name: 'a', weight: 0.5, normalized: 1, value: '', explanation: '' },
      { name: 'b', weight: 0.5, normalized: 1, value: '', explanation: '' },
    ]);
    const withOneMissing = combineWeighted([
      { name: 'a', weight: 0.5, normalized: 1, value: '', explanation: '' },
      { name: 'b', weight: 0.5, normalized: null, value: '', explanation: '' },
    ]);
    expect(withAll.score).toBe(100);
    expect(withOneMissing.score).toBe(100);
  });
});

describe('score labels', () => {
  it('maps each band to its label at both boundaries', () => {
    expect(labelForScore(100)).toBe('Excellent');
    expect(labelForScore(85)).toBe('Excellent');
    expect(labelForScore(84)).toBe('Good');
    expect(labelForScore(70)).toBe('Good');
    expect(labelForScore(69)).toBe('Fair');
    expect(labelForScore(50)).toBe('Fair');
    expect(labelForScore(49)).toBe('Poor');
    expect(labelForScore(30)).toBe('Poor');
    expect(labelForScore(29)).toBe('Very poor');
    expect(labelForScore(0)).toBe('Very poor');
  });

  it('treats a null score as Unavailable, never as Very poor', () => {
    expect(labelForScore(null)).toBe('Unavailable');
    expect(labelForScore(undefined)).toBe('Unavailable');
    expect(labelForScore(Number.NaN)).toBe('Unavailable');
  });

  it('has contiguous, non-overlapping bands covering 0..100', () => {
    for (let i = 0; i < SCORE_BANDS.length - 1; i += 1) {
      expect(SCORE_BANDS[i]!.min).toBe(SCORE_BANDS[i + 1]!.max + 1);
    }
    expect(SCORE_BANDS[0]!.max).toBe(100);
    expect(SCORE_BANDS[SCORE_BANDS.length - 1]!.min).toBe(0);
  });
});

describe('config integrity', () => {
  it('every activity weight set sums to 1', () => {
    const sum = (o: Record<string, number>) => Object.values(o).reduce((a, b) => a + b, 0);
    expect(sum(SKIING.weights)).toBeCloseTo(1);
    expect(sum(SURFING.weights)).toBeCloseTo(1);
    expect(sum(OUTDOOR.weights)).toBeCloseTo(1);
    expect(sum(INDOOR.pushWeights)).toBeCloseTo(1);
  });

  it('the indoor model cannot exceed 100 at maximum push', () => {
    expect(INDOOR.base + INDOOR.pushRange).toBe(100);
  });
});

describe('skiing', () => {
  const excellent = metrics({
    temperatureMaxC: -4,
    temperatureMinC: -12,
    recentSnowfallCm: 35,
    snowfallCm: 12,
    rainMm: 0,
    windGustMaxKph: 18,
    weatherCode: 71,
  });

  it('scores excellent conditions highly', () => {
    const result = scoreSkiing(excellent, MARINE_INLAND);
    expect(result.available).toBe(true);
    expect(result.score).toBeGreaterThanOrEqual(85);
    expect(result.label).toBe('Excellent');
  });

  it('scores a warm, rainy, snowless day very poorly', () => {
    const result = scoreSkiing(
      metrics({
        temperatureMaxC: 16,
        recentSnowfallCm: 0,
        snowfallCm: 0,
        rainMm: 14,
        windGustMaxKph: 25,
      }),
      MARINE_INLAND,
    );
    expect(result.score).toBeLessThan(30);
    expect(result.label).toBe('Very poor');
  });

  it('penalises rain relative to an otherwise identical dry day', () => {
    const dry = scoreSkiing(metrics({ ...excellent, rainMm: 0 }), MARINE_INLAND);
    const wet = scoreSkiing(metrics({ ...excellent, rainMm: 12 }), MARINE_INLAND);
    expect(wet.score!).toBeLessThan(dry.score!);
  });

  it('penalises strong gusts relative to an otherwise identical calm day', () => {
    const calm = scoreSkiing(metrics({ ...excellent, windGustMaxKph: 10 }), MARINE_INLAND);
    const gale = scoreSkiing(metrics({ ...excellent, windGustMaxKph: 95 }), MARINE_INLAND);
    expect(gale.score!).toBeLessThan(calm.score!);
  });

  it('prefers slightly below freezing over both well above and far below', () => {
    const ideal = scoreSkiing(metrics({ ...excellent, temperatureMaxC: -3 }), MARINE_INLAND);
    const warm = scoreSkiing(metrics({ ...excellent, temperatureMaxC: 5 }), MARINE_INLAND);
    const frigid = scoreSkiing(metrics({ ...excellent, temperatureMaxC: -24 }), MARINE_INLAND);
    expect(ideal.score!).toBeGreaterThan(warm.score!);
    expect(ideal.score!).toBeGreaterThan(frigid.score!);
  });

  it('caps a snowless summer day rather than rewarding it for being dry and calm', () => {
    const result = scoreSkiing(
      metrics({
        temperatureMaxC: 24,
        recentSnowfallCm: 0,
        snowfallCm: 0,
        rainMm: 0,
        windGustMaxKph: 12,
      }),
      MARINE_INLAND,
    );
    expect(result.score!).toBeLessThanOrEqual(SKIING.noSnowGate.cappedScore);
    expect(result.label).toBe('Very poor');
    expect(result.explanation).toMatch(/no snow/i);
  });

  it('does not apply the no-snow gate when it is cold enough for a base to survive', () => {
    const cold = scoreSkiing(
      metrics({ temperatureMaxC: -5, recentSnowfallCm: 0, rainMm: 0, windGustMaxKph: 12 }),
      MARINE_INLAND,
    );
    expect(cold.score!).toBeGreaterThan(SKIING.noSnowGate.cappedScore);
  });

  it('always discloses that snow base and resort conditions are unknown', () => {
    const result = scoreSkiing(excellent, MARINE_INLAND);
    expect(result.explanation).toMatch(/snow base/i);
    expect(result.explanation).toMatch(/lift status|avalanche/i);
  });

  it('is unavailable rather than zero when temperature and snowfall are both missing', () => {
    const result = scoreSkiing(
      metrics({ temperatureMaxC: null, recentSnowfallCm: null }),
      MARINE_INLAND,
    );
    expect(result.available).toBe(false);
    expect(result.score).toBeNull();
    expect(result.label).toBe('Unavailable');
  });
});

describe('surfing', () => {
  const good = metrics({
    waveHeightM: 1.5,
    wavePeriodSeconds: 11,
    windSpeedMaxKph: 8,
    windGustMaxKph: 18,
    apparentTemperatureMaxC: 20,
    seaSurfaceTemperatureC: 18,
    precipitationMm: 0,
  });

  it('scores good recreational conditions highly', () => {
    const result = scoreSurfing(good, MARINE_AVAILABLE);
    expect(result.available).toBe(true);
    expect(result.score).toBeGreaterThanOrEqual(85);
  });

  it('scores tiny waves poorly — flat is not good', () => {
    const result = scoreSurfing(metrics({ ...good, waveHeightM: 0.15 }), MARINE_AVAILABLE);
    expect(result.score).toBeLessThan(50);
  });

  it('does NOT treat bigger waves as always better', () => {
    const ideal = scoreSurfing(metrics({ ...good, waveHeightM: 1.5 }), MARINE_AVAILABLE);
    const huge = scoreSurfing(metrics({ ...good, waveHeightM: 5 }), MARINE_AVAILABLE);
    expect(huge.score!).toBeLessThan(ideal.score!);
  });

  it('caps dangerously large surf well below "Fair" and says why', () => {
    const result = scoreSurfing(
      metrics({ ...good, waveHeightM: 6, wavePeriodSeconds: 14 }),
      MARINE_AVAILABLE,
    );
    expect(result.score!).toBeLessThanOrEqual(SURFING.hazard.cappedScore);
    expect(result.explanation).toMatch(/hazardous/i);
  });

  it('caps the score for storm-force gusts even when the swell looks perfect', () => {
    const result = scoreSurfing(metrics({ ...good, windGustMaxKph: 85 }), MARINE_AVAILABLE);
    expect(result.score!).toBeLessThanOrEqual(SURFING.hazard.cappedScore);
    expect(result.explanation).toMatch(/gusts/i);
  });

  it('caps the score during a thunderstorm', () => {
    const result = scoreSurfing(metrics({ ...good, weatherCode: 95 }), MARINE_AVAILABLE);
    expect(result.score!).toBeLessThanOrEqual(SURFING.hazard.cappedScore);
  });

  it('prefers long-period groundswell over short-period wind slop', () => {
    const ground = scoreSurfing(metrics({ ...good, wavePeriodSeconds: 12 }), MARINE_AVAILABLE);
    const slop = scoreSurfing(metrics({ ...good, wavePeriodSeconds: 4 }), MARINE_AVAILABLE);
    expect(slop.score!).toBeLessThan(ground.score!);
  });

  it('penalises blown-out wind', () => {
    const clean = scoreSurfing(metrics({ ...good, windSpeedMaxKph: 6 }), MARINE_AVAILABLE);
    const blown = scoreSurfing(metrics({ ...good, windSpeedMaxKph: 44 }), MARINE_AVAILABLE);
    expect(blown.score!).toBeLessThan(clean.score!);
  });

  it('is unavailable — not zero — for an inland location', () => {
    const result = scoreSurfing(metrics({ waveHeightM: null }), MARINE_INLAND);
    expect(result.available).toBe(false);
    expect(result.score).toBeNull();
    expect(result.label).toBe('Unavailable');
    expect(result.explanation).toMatch(/inland/i);
  });

  it('is unavailable when a single day is missing wave height or period', () => {
    expect(
      scoreSurfing(metrics({ ...good, waveHeightM: null }), MARINE_AVAILABLE).score,
    ).toBeNull();
    expect(
      scoreSurfing(metrics({ ...good, wavePeriodSeconds: null }), MARINE_AVAILABLE).score,
    ).toBeNull();
  });

  it('discloses the city-coordinates assumption and the wind-direction omission', () => {
    const result = scoreSurfing(good, MARINE_AVAILABLE);
    expect(result.explanation).toMatch(/city coordinates/i);
    expect(result.explanation).toMatch(/wind direction/i);
    expect(result.explanation).toMatch(/intermediate/i);
  });
});

describe('outdoor sightseeing', () => {
  const pleasant = metrics({
    apparentTemperatureMaxC: 21,
    precipitationMm: 0,
    precipitationHours: 0,
    windSpeedMaxKph: 9,
    sunshineHours: 8,
    daylightHours: 14,
    weatherCode: 1,
  });

  it('scores a pleasant dry day highly', () => {
    const result = scoreOutdoorSightseeing(pleasant);
    expect(result.score).toBeGreaterThanOrEqual(85);
    expect(result.label).toBe('Excellent');
  });

  it('scores a cold, wet, windy day poorly', () => {
    const result = scoreOutdoorSightseeing(
      metrics({
        apparentTemperatureMaxC: 2,
        precipitationMm: 18,
        precipitationHours: 11,
        windSpeedMaxKph: 48,
        sunshineHours: 0.2,
        daylightHours: 9,
        weatherCode: 65,
      }),
    );
    expect(result.score).toBeLessThan(30);
  });

  it('still rates a dry, mild, fully overcast day as good — sun is a bonus, not a requirement', () => {
    const result = scoreOutdoorSightseeing(
      metrics({ ...pleasant, sunshineHours: 0, cloudCoverPercent: 100, weatherCode: 3 }),
    );
    expect(result.score).toBeGreaterThanOrEqual(70);
  });

  it('ranks a light shower above a downpour', () => {
    const light = scoreOutdoorSightseeing(
      metrics({ ...pleasant, precipitationMm: 1, precipitationHours: 1 }),
    );
    const heavy = scoreOutdoorSightseeing(
      metrics({ ...pleasant, precipitationMm: 12, precipitationHours: 9 }),
    );
    expect(heavy.score!).toBeLessThan(light.score!);
  });

  it('distinguishes a short burst from all-day drizzle at equal totals', () => {
    const burst = scoreOutdoorSightseeing(
      metrics({ ...pleasant, precipitationMm: 5, precipitationHours: 1 }),
    );
    const drizzle = scoreOutdoorSightseeing(
      metrics({ ...pleasant, precipitationMm: 5, precipitationHours: 10 }),
    );
    expect(drizzle.score!).toBeLessThan(burst.score!);
  });

  it('flags poor visibility in the explanation', () => {
    const result = scoreOutdoorSightseeing(metrics({ ...pleasant, visibilityKm: 1.5 }));
    expect(result.explanation).toMatch(/visibility/i);
  });
});

describe('indoor sightseeing', () => {
  it('scores a stormy day very highly', () => {
    const result = scoreIndoorSightseeing(
      metrics({
        weatherCode: 95,
        precipitationMm: 22,
        precipitationHours: 10,
        windGustMaxKph: 75,
        apparentTemperatureMaxC: 8,
      }),
    );
    expect(result.score).toBeGreaterThanOrEqual(85);
    expect(result.label).toBe('Excellent');
  });

  it('is driven up by heat as well as by cold — thermal discomfort is symmetric', () => {
    const mild = scoreIndoorSightseeing(metrics({ apparentTemperatureMaxC: 21 }));
    const baking = scoreIndoorSightseeing(metrics({ apparentTemperatureMaxC: 40 }));
    const freezing = scoreIndoorSightseeing(metrics({ apparentTemperatureMaxC: -12 }));
    expect(baking.score!).toBeGreaterThan(mild.score!);
    expect(freezing.score!).toBeGreaterThan(mild.score!);
  });

  it('keeps a floor on a perfect day — museums are never "Very poor"', () => {
    const result = scoreIndoorSightseeing(
      metrics({
        apparentTemperatureMaxC: 22,
        precipitationMm: 0,
        windGustMaxKph: 8,
        sunshineHours: 13,
        daylightHours: 14,
        weatherCode: 0,
      }),
    );
    expect(result.score!).toBeGreaterThanOrEqual(INDOOR.base - INDOOR.opportunityCostMax);
    expect(result.label).not.toBe('Very poor');
  });

  it('is NOT the inverse of the outdoor score', () => {
    const day = metrics({
      apparentTemperatureMaxC: 19,
      precipitationMm: 0,
      precipitationHours: 0,
      windSpeedMaxKph: 8,
      windGustMaxKph: 16,
      sunshineHours: 0.5,
      daylightHours: 14,
      cloudCoverPercent: 95,
      weatherCode: 3,
    });
    const outdoor = scoreOutdoorSightseeing(day);
    const indoor = scoreIndoorSightseeing(day);

    expect(indoor.score! + outdoor.score!).not.toBe(100);
    expect(outdoor.score!).toBeGreaterThanOrEqual(70);
    expect(indoor.score!).toBeGreaterThanOrEqual(50);
  });

  it('rises as the outdoor score falls across a spectrum of days, without being 100 - outdoor', () => {
    const days = [
      metrics({ apparentTemperatureMaxC: 22, precipitationMm: 0, sunshineHours: 12 }),
      metrics({ apparentTemperatureMaxC: 18, precipitationMm: 3, precipitationHours: 3 }),
      metrics({
        apparentTemperatureMaxC: 6,
        precipitationMm: 20,
        precipitationHours: 12,
        windGustMaxKph: 70,
        weatherCode: 65,
      }),
    ];
    const outdoorScores = days.map((d) => scoreOutdoorSightseeing(d).score!);
    const indoorScores = days.map((d) => scoreIndoorSightseeing(d).score!);

    expect(outdoorScores[0]!).toBeGreaterThan(outdoorScores[2]!);
    expect(indoorScores[0]!).toBeLessThan(indoorScores[2]!);
    days.forEach((_, i) => expect(outdoorScores[i]! + indoorScores[i]!).not.toBe(100));
  });

  it('reports the opportunity cost as a negative contribution', () => {
    const result = scoreIndoorSightseeing(
      metrics({
        apparentTemperatureMaxC: 22,
        precipitationMm: 0,
        sunshineHours: 13,
        daylightHours: 14,
      }),
    );
    const opportunity = result.factors.find((f) => f.name === 'Missing a nice day');
    expect(opportunity).toBeDefined();
    expect(opportunity!.contribution).toBeLessThan(0);
  });
});

describe('scoreDay', () => {
  it('always returns all four activities in a stable order', () => {
    const result = scoreDay(metrics(), MARINE_INLAND);
    expect(result.map((r) => r.activity)).toEqual([
      'SKIING',
      'SURFING',
      'OUTDOOR_SIGHTSEEING',
      'INDOOR_SIGHTSEEING',
    ]);
  });

  it('keeps every produced score within 0..100 across a wide sweep of inputs', () => {
    const temps = [-40, -10, 0, 15, 30, 50];
    const precip = [0, 5, 50, 300];
    const winds = [0, 30, 120, 250];
    const waves = [0, 1.5, 4, 20];

    for (const t of temps) {
      for (const p of precip) {
        for (const w of winds) {
          for (const h of waves) {
            const day = metrics({
              temperatureMaxC: t,
              apparentTemperatureMaxC: t,
              precipitationMm: p,
              rainMm: p,
              precipitationHours: 12,
              snowfallCm: p / 2,
              recentSnowfallCm: p,
              windSpeedMaxKph: w,
              windGustMaxKph: w * 1.4,
              waveHeightM: h,
              wavePeriodSeconds: 10,
            });
            for (const score of scoreDay(day, MARINE_AVAILABLE)) {
              if (score.score !== null) {
                expect(score.score).toBeGreaterThanOrEqual(0);
                expect(score.score).toBeLessThanOrEqual(100);
                expect(Number.isInteger(score.score)).toBe(true);
                expect(score.label).toBe(labelForScore(score.score));
              } else {
                expect(score.available).toBe(false);
                expect(score.label).toBe('Unavailable');
              }
            }
          }
        }
      }
    }
  });

  it('never returns a score without an explanation', () => {
    for (const score of scoreDay(metrics(), MARINE_AVAILABLE)) {
      expect(score.explanation.length).toBeGreaterThan(20);
    }
  });
});
