import type { BestDay } from '@activity-forecast/shared';
import { ACTIVITY_ICONS, ACTIVITY_LABELS } from '@activity-forecast/shared';
import { ScoreBadge } from './ScoreBadge.js';
import { formatDayLong } from '../lib/formatting.js';

interface BestDaySummaryProps {
  bestDays: BestDay[];
}

export function BestDaySummary({ bestDays }: BestDaySummaryProps) {
  return (
    <section className="panel" aria-labelledby="best-days-heading">
      <h2 className="panel__title" id="best-days-heading">
        Best day for each activity
      </h2>
      <ul className="best-days">
        {bestDays.map((best) => (
          <li className="best-day" key={best.activity}>
            <p className="best-day__activity">
              <span className="best-day__icon" aria-hidden="true">
                {ACTIVITY_ICONS[best.activity]}
              </span>
              {ACTIVITY_LABELS[best.activity]}
            </p>
            {best.available && best.date ? (
              <>
                <p className="best-day__date">{formatDayLong(best.date)}</p>
                <ScoreBadge score={best.score} label={best.label} available />
              </>
            ) : (
              <>
                <p className="best-day__date best-day__date--muted">Not available here</p>
                <p className="best-day__reason">{best.reason}</p>
              </>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
