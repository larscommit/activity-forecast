import type { ActivityType, ScoreLabel } from '@activity-forecast/shared';
import { labelForScore, UNAVAILABLE_LABEL } from '@activity-forecast/shared';
import type { ActivityScore, ScoreFactor } from './types.js';

export { labelForScore, UNAVAILABLE_LABEL };
export type { ScoreLabel };

export function scored(
  activity: ActivityType,
  score: number,
  explanation: string,
  factors: ScoreFactor[],
): ActivityScore {
  return {
    activity,
    score,
    label: labelForScore(score),
    available: true,
    explanation,
    factors,
  };
}

export function unavailable(
  activity: ActivityType,
  explanation: string,
  factors: ScoreFactor[] = [],
): ActivityScore {
  return {
    activity,
    score: null,
    label: UNAVAILABLE_LABEL,
    available: false,
    explanation,
    factors,
  };
}
