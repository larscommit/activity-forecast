import type { ActivityType } from '@activity-forecast/shared';
import { ACTIVITY_TYPES } from '@activity-forecast/shared';
import { scoreSkiing } from './skiing.js';
import { scoreSurfing } from './surfing.js';
import { scoreOutdoorSightseeing } from './outdoorSightseeing.js';
import { scoreIndoorSightseeing } from './indoorSightseeing.js';
import type { ActivityScore, DayMetrics, ScoringContext } from './types.js';

export * from './types.js';
export * from './normalization.js';
export * from './labels.js';
export { scoreSkiing, SKIING_CAVEAT } from './skiing.js';
export { scoreSurfing, SURFING_CAVEAT } from './surfing.js';
export { scoreOutdoorSightseeing } from './outdoorSightseeing.js';
export { scoreIndoorSightseeing } from './indoorSightseeing.js';

export function scoreDay(metrics: DayMetrics, context: ScoringContext): ActivityScore[] {
  const byActivity: Record<ActivityType, ActivityScore> = {
    SKIING: scoreSkiing(metrics, context),
    SURFING: scoreSurfing(metrics, context),
    OUTDOOR_SIGHTSEEING: scoreOutdoorSightseeing(metrics),
    INDOOR_SIGHTSEEING: scoreIndoorSightseeing(metrics),
  };
  return ACTIVITY_TYPES.map((activity) => byActivity[activity]);
}
