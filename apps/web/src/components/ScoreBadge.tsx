import type { ScoreLabel } from '@activity-forecast/shared';

const LABEL_CLASS: Record<ScoreLabel, string> = {
  Excellent: 'score--excellent',
  Good: 'score--good',
  Fair: 'score--fair',
  Poor: 'score--poor',
  'Very poor': 'score--very-poor',
  Unavailable: 'score--unavailable',
};

interface ScoreBadgeProps {
  score: number | null;
  label: string;
  available: boolean;
}

export function ScoreBadge({ score, label, available }: ScoreBadgeProps) {
  const className = LABEL_CLASS[label as ScoreLabel] ?? 'score--unavailable';

  if (!available || score === null) {
    return (
      <span className={`score ${className}`}>
        <span className="score__value" aria-hidden="true">
          —
        </span>
        <span className="score__label">Unavailable</span>
      </span>
    );
  }

  return (
    <span className={`score ${className}`}>
      <span className="score__value">{score}</span>
      <span className="score__label">{label}</span>
      <span className="score__bar" aria-hidden="true">
        <span className="score__bar-fill" style={{ width: `${score}%` }} />
      </span>
    </span>
  );
}

export function describeScore(activityLabel: string, score: number | null, label: string): string {
  return score === null
    ? `${activityLabel}: unavailable`
    : `${activityLabel}: ${score} out of 100, ${label}`;
}
