import type { Band, Ramp } from '../config/scoringConfig.js';
import { SCORE_RANGE } from '../config/scoringConfig.js';
import type { WeightedFactor } from './types.js';

export function clamp01(value: number): number {
  if (Number.isNaN(value)) return 0;
  return Math.min(1, Math.max(0, value));
}

export function clampScore(value: number): number {
  if (Number.isNaN(value)) return SCORE_RANGE.min;
  return Math.round(Math.min(SCORE_RANGE.max, Math.max(SCORE_RANGE.min, value)));
}

export function band(value: number, { zeroLow, oneLow, oneHigh, zeroHigh }: Band): number {
  if (value <= zeroLow || value >= zeroHigh) return 0;
  if (value >= oneLow && value <= oneHigh) return 1;
  if (value < oneLow) {
    const span = oneLow - zeroLow;
    return span <= 0 ? 1 : clamp01((value - zeroLow) / span);
  }
  const span = zeroHigh - oneHigh;
  return span <= 0 ? 1 : clamp01((zeroHigh - value) / span);
}

export function ramp(value: number, { best, worst }: Ramp): number {
  if (best === worst) return value >= best ? 1 : 0;
  return clamp01((value - worst) / (best - worst));
}

export function round(value: number, decimals = 1): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

export function formatMeasurement(
  value: number | null | undefined,
  unit: string,
  decimals = 1,
): string {
  if (value === null || value === undefined || Number.isNaN(value)) return 'no data';
  return `${round(value, decimals)}${unit}`;
}

export interface WeightedResult {
  readonly score: number;
  readonly factors: {
    name: string;
    value: string;
    contribution: number;
    explanation: string;
  }[];
}

export function combineWeighted(factors: readonly WeightedFactor[]): WeightedResult {
  const usable = factors.filter((f) => f.normalized !== null);
  const totalWeight = usable.reduce((sum, f) => sum + f.weight, 0);

  if (totalWeight <= 0) {
    return {
      score: 0,
      factors: factors.map((f) => ({
        name: f.name,
        value: f.value,
        contribution: 0,
        explanation: f.explanation,
      })),
    };
  }

  const detailed = factors.map((f) => {
    const effectiveWeight = f.normalized === null ? 0 : f.weight / totalWeight;
    const contribution = round((f.normalized ?? 0) * effectiveWeight * 100, 1);
    return {
      name: f.name,
      value: f.value,
      contribution,
      explanation: f.explanation,
    };
  });

  const score = detailed.reduce((sum, f) => sum + f.contribution, 0);
  return { score, factors: detailed };
}

export function rescaleContributions(
  factors: WeightedResult['factors'],
  rawScore: number,
  finalScore: number,
): WeightedResult['factors'] {
  if (rawScore <= 0) return factors;
  const factor = finalScore / rawScore;
  return factors.map((f) => ({ ...f, contribution: round(f.contribution * factor, 1) }));
}
