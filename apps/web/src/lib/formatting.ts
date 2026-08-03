function toUtcDate(isoDate: string): Date {
  return new Date(`${isoDate}T12:00:00Z`);
}

export function formatDayLong(isoDate: string): string {
  return toUtcDate(isoDate).toLocaleDateString(undefined, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  });
}

export function formatWeekday(isoDate: string): string {
  return toUtcDate(isoDate).toLocaleDateString(undefined, { weekday: 'short', timeZone: 'UTC' });
}

export function formatDayShort(isoDate: string): string {
  return toUtcDate(isoDate).toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  });
}

export function formatNumber(value: number | null | undefined, unit: string, decimals = 1): string {
  if (value === null || value === undefined) return '—';
  const factor = 10 ** decimals;
  return `${Math.round(value * factor) / factor}${unit}`;
}

export function formatGeneratedAt(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}
