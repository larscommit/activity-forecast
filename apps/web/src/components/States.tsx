import type { FriendlyError } from '../api/client.js';

export function ForecastSkeleton() {
  return (
    <section className="panel" aria-hidden="true">
      <div className="skeleton skeleton--title" />
      <div className="skeleton-grid">
        {Array.from({ length: 7 }, (_, i) => (
          <div className="skeleton-row" key={i}>
            <div className="skeleton skeleton--day" />
            <div className="skeleton skeleton--score" />
            <div className="skeleton skeleton--score" />
            <div className="skeleton skeleton--score" />
            <div className="skeleton skeleton--score" />
          </div>
        ))}
      </div>
    </section>
  );
}

export function EmptyState() {
  return (
    <section className="panel empty">
      <h2 className="panel__title">Start with a place</h2>
      <p>
        Search for any city or town and we&rsquo;ll rank the next seven days for skiing, surfing,
        outdoor sightseeing and indoor sightseeing — with the reasoning behind every score.
      </p>
      <p className="empty__examples">
        Try <strong>Chamonix</strong> for mountains, <strong>Ericeira</strong> for surf, or{' '}
        <strong>Springfield</strong> to see how ambiguous names are handled.
      </p>
    </section>
  );
}

export function ChooseLocationState({ count }: { count: number }) {
  return (
    <section className="panel empty">
      <h2 className="panel__title">{count} places match</h2>
      <p>
        Pick one from the list on the left and the seven-day ranking will appear here. We show the
        administrative area and country for each so you can tell them apart.
      </p>
    </section>
  );
}

export function NoResultsState({ query }: { query: string }) {
  return (
    <section className="panel empty">
      <h2 className="panel__title">No places matched &ldquo;{query}&rdquo;</h2>
      <p>
        Check the spelling, or try a nearby larger town. The geocoder works best with settlement
        names rather than landmarks, postcodes or regions.
      </p>
    </section>
  );
}

interface ErrorStateProps {
  error: FriendlyError;
  onRetry?: () => void;
  title?: string;
}

export function ErrorState({ error, onRetry, title = 'Something went wrong' }: ErrorStateProps) {
  return (
    <section className="panel error" role="alert">
      <h2 className="panel__title">{title}</h2>
      <p>{error.message}</p>
      {error.retryable ? (
        <>
          <p className="error__guidance">
            This usually clears up on its own. If it keeps happening, check that the API is running
            and that you have a working internet connection.
          </p>
          {onRetry && (
            <button type="button" className="button button--primary" onClick={onRetry}>
              Try again
            </button>
          )}
        </>
      ) : (
        <p className="error__guidance">
          Retrying is unlikely to help with this one — it points to a problem with the data itself
          rather than a temporary outage.
        </p>
      )}
    </section>
  );
}
