export type ScoreLabel = 'Excellent' | 'Good' | 'Fair' | 'Poor' | 'Very poor' | 'Unavailable';

export interface ScoreBand {
  readonly label: ScoreLabel;
  readonly min: number;
  readonly max: number;
}

export const SCORE_BANDS: readonly ScoreBand[] = [
  { label: 'Excellent', min: 85, max: 100 },
  { label: 'Good', min: 70, max: 84 },
  { label: 'Fair', min: 50, max: 69 },
  { label: 'Poor', min: 30, max: 49 },
  { label: 'Very poor', min: 0, max: 29 },
];

export const UNAVAILABLE_LABEL: ScoreLabel = 'Unavailable';

export function labelForScore(score: number | null | undefined): ScoreLabel {
  if (score === null || score === undefined || Number.isNaN(score)) return UNAVAILABLE_LABEL;
  const band = SCORE_BANDS.find((b) => score >= b.min && score <= b.max);
  return band?.label ?? UNAVAILABLE_LABEL;
}
