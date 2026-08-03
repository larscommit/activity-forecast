import type { ActivityScore, ForecastDay } from '@activity-forecast/shared';
import { ACTIVITY_ICONS, ACTIVITY_LABELS, ACTIVITY_TYPES } from '@activity-forecast/shared';
import { ScoreBadge } from './ScoreBadge.js';
import { formatDayShort, formatNumber, formatWeekday } from '../lib/formatting.js';

interface ForecastTableProps {
  days: ForecastDay[];
  bestDateByActivity: Partial<Record<string, string | null>>;
}

export function ForecastTable({ days, bestDateByActivity }: ForecastTableProps) {
  return (
    <section className="panel" aria-labelledby="forecast-heading">
      <h2 className="panel__title" id="forecast-heading">
        Next seven days
      </h2>

      <div className="forecast" role="table" aria-label="Activity scores for the next seven days">
        <div className="forecast__head" role="row">
          <span className="forecast__cell forecast__cell--head" role="columnheader">
            Day
          </span>
          {ACTIVITY_TYPES.map((activity) => (
            <span
              className="forecast__cell forecast__cell--head"
              role="columnheader"
              key={activity}
            >
              <span aria-hidden="true">{ACTIVITY_ICONS[activity]} </span>
              {ACTIVITY_LABELS[activity]}
            </span>
          ))}
        </div>

        {days.map((day) => (
          <DayRow key={day.date} day={day} bestDateByActivity={bestDateByActivity} />
        ))}
      </div>
    </section>
  );
}

function DayRow({
  day,
  bestDateByActivity,
}: {
  day: ForecastDay;
  bestDateByActivity: ForecastTableProps['bestDateByActivity'];
}) {
  const summary = day.weatherSummary;

  return (
    <div className="forecast__row-group">
      <div className="forecast__row" role="row">
        <span className="forecast__cell forecast__cell--day" role="rowheader">
          <span className="forecast__weekday">{formatWeekday(day.date)}</span>
          <span className="forecast__date">{formatDayShort(day.date)}</span>
          <span className="forecast__weather">{summary.weatherDescription}</span>
          <span className="forecast__temps">
            {formatNumber(summary.maximumTemperatureC, '°', 0)} /{' '}
            {formatNumber(summary.minimumTemperatureC, '°', 0)}
          </span>
        </span>

        {ACTIVITY_TYPES.map((activity) => {
          const score = day.activities.find((a) => a.activity === activity);
          const isBest = bestDateByActivity[activity] === day.date;
          return (
            <span className="forecast__cell" role="cell" key={activity}>
              <span className="forecast__cell-label" aria-hidden="true">
                {ACTIVITY_LABELS[activity]}
              </span>
              {score ? (
                <ScoreBadge score={score.score} label={score.label} available={score.available} />
              ) : (
                <span className="score score--unavailable">—</span>
              )}
              {isBest && <span className="forecast__best">★ Best day</span>}
            </span>
          );
        })}
      </div>

      <details className="details">
        <summary className="details__summary">
          Why these scores? <span className="details__hint">{formatDayShort(day.date)}</span>
        </summary>
        <div className="details__body">
          <WeatherFacts day={day} />
          {day.activities.map((activity) => (
            <ActivityExplanation key={activity.activity} score={activity} />
          ))}
        </div>
      </details>
    </div>
  );
}

function WeatherFacts({ day }: { day: ForecastDay }) {
  const s = day.weatherSummary;
  const facts: [string, string][] = [
    ['Conditions', s.weatherDescription],
    [
      'Temperature',
      `${formatNumber(s.maximumTemperatureC, '°C')} / ${formatNumber(s.minimumTemperatureC, '°C')}`,
    ],
    ['Feels like (max)', formatNumber(s.apparentMaximumTemperatureC, '°C')],
    ['Precipitation', formatNumber(s.precipitationMm, ' mm')],
    [
      'Wind / gusts',
      `${formatNumber(s.maximumWindKph, '')} / ${formatNumber(s.maximumWindGustKph, ' km/h')}`,
    ],
    [
      'Sunshine',
      `${formatNumber(s.sunshineHours, ' h')} of ${formatNumber(s.daylightHours, ' h')} daylight`,
    ],
    ['Cloud cover', formatNumber(s.cloudCoverPercent, '%', 0)],
    ['Visibility', formatNumber(s.visibilityKm, ' km', 0)],
    ['Snow (3-day total)', formatNumber(s.recentSnowfallCm, ' cm')],
  ];

  if (s.waveHeightM !== null || s.wavePeriodSeconds !== null) {
    facts.push([
      'Waves',
      `${formatNumber(s.waveHeightM, ' m')} at ${formatNumber(s.wavePeriodSeconds, ' s')}`,
    ]);
    if (s.seaSurfaceTemperatureC !== null) {
      facts.push(['Sea temperature', formatNumber(s.seaSurfaceTemperatureC, '°C')]);
    }
  }

  return (
    <div className="facts">
      <h3 className="facts__title">Measurements</h3>
      <dl className="facts__list">
        {facts.map(([term, value]) => (
          <div className="facts__item" key={term}>
            <dt>{term}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

function ActivityExplanation({ score }: { score: ActivityScore }) {
  return (
    <article className="explanation">
      <h3 className="explanation__title">
        <span aria-hidden="true">{ACTIVITY_ICONS[score.activity]} </span>
        {ACTIVITY_LABELS[score.activity]}
        {' — '}
        {score.available && score.score !== null
          ? `${score.score}/100 (${score.label})`
          : 'Unavailable'}
      </h3>
      <p className="explanation__text">{score.explanation}</p>

      {score.factors.length > 0 && (
        <table className="factors">
          <caption className="factors__caption">Points contributed by each factor</caption>
          <thead>
            <tr>
              <th scope="col">Factor</th>
              <th scope="col">Measurement</th>
              <th scope="col">Points</th>
              <th scope="col">Reasoning</th>
            </tr>
          </thead>
          <tbody>
            {score.factors.map((factor) => (
              <tr key={factor.name}>
                <th scope="row">{factor.name}</th>
                <td>{factor.value}</td>
                <td className={factor.contribution < 0 ? 'factors__points--negative' : ''}>
                  {factor.contribution > 0 ? '+' : ''}
                  {factor.contribution}
                </td>
                <td>{factor.explanation}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </article>
  );
}
