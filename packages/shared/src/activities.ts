export const ACTIVITY_TYPES = [
  'SKIING',
  'SURFING',
  'OUTDOOR_SIGHTSEEING',
  'INDOOR_SIGHTSEEING',
] as const;

export type ActivityType = (typeof ACTIVITY_TYPES)[number];

export const ACTIVITY_LABELS: Record<ActivityType, string> = {
  SKIING: 'Skiing',
  SURFING: 'Surfing',
  OUTDOOR_SIGHTSEEING: 'Outdoor sightseeing',
  INDOOR_SIGHTSEEING: 'Indoor sightseeing',
};

export const ACTIVITY_ICONS: Record<ActivityType, string> = {
  SKIING: '⛷',
  SURFING: '🏄',
  OUTDOOR_SIGHTSEEING: '🏞',
  INDOOR_SIGHTSEEING: '🏛',
};
