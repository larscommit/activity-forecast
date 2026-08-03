import { describe, expect, it } from 'vitest';
import { formatDayLong, formatDayShort, formatNumber, formatWeekday } from './formatting.js';

describe('date formatting', () => {
  it('does not shift the day regardless of the runtime timezone', () => {
    expect(formatDayLong('2026-08-01')).toMatch(/\b1\b/);
    expect(formatDayLong('2026-08-01')).not.toMatch(/\b31\b/);
    expect(formatDayShort('2026-08-01')).toMatch(/\b1\b/);
  });

  it('reports the correct weekday', () => {
    expect(formatWeekday('2026-08-01')).toMatch(/sat/i);
  });
});

describe('formatNumber', () => {
  it('renders an em dash for missing values rather than 0', () => {
    expect(formatNumber(null, ' m')).toBe('—');
    expect(formatNumber(undefined, ' m')).toBe('—');
    expect(formatNumber(0, ' m')).toBe('0 m');
  });

  it('rounds to the requested precision', () => {
    expect(formatNumber(1.2345, ' m')).toBe('1.2 m');
    expect(formatNumber(1.2345, ' m', 2)).toBe('1.23 m');
    expect(formatNumber(21.6, '°', 0)).toBe('22°');
  });
});
