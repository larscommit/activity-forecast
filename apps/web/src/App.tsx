import { useCallback, useEffect, useState } from 'react';
import type { Location } from '@activity-forecast/shared';
import { fetchActivityForecast, searchLocations } from './api/client.js';
import { useRequest } from './api/useRequest.js';
import { SearchForm } from './components/SearchForm.js';
import { LocationPicker, formatLocation } from './components/LocationPicker.js';
import { BestDaySummary } from './components/BestDaySummary.js';
import { ForecastTable } from './components/ForecastTable.js';
import { AssumptionsPanel } from './components/AssumptionsPanel.js';
import {
  ChooseLocationState,
  EmptyState,
  ErrorState,
  ForecastSkeleton,
  NoResultsState,
} from './components/States.js';
import { formatGeneratedAt } from './lib/formatting.js';
import logoUrl from './assets/collinson-group-logo.svg';

export function App() {
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<Location | null>(null);

  const search = useRequest(searchLocations);
  const forecast = useRequest(fetchActivityForecast);

  const handleSearch = useCallback(
    (nextQuery: string) => {
      setQuery(nextQuery);
      setSelected(null);
      forecast.reset();
      void search.run(nextQuery);
    },
    [search, forecast],
  );

  const handleSelect = useCallback(
    (location: Location) => {
      setSelected(location);
      void forecast.run(location);
    },
    [forecast],
  );

  const searchResults = search.state.status === 'success' ? search.state.data : null;
  useEffect(() => {
    if (searchResults?.length === 1 && selected === null) {
      handleSelect(searchResults[0]!);
    }
  }, [searchResults, selected, handleSelect]);

  const statusMessage = buildStatusMessage(search.state.status, searchResults?.length, selected);

  return (
    <div className="app-shell">
      <header className="topbar">
        <img className="topbar__logo" src={logoUrl} alt="Collinson Group" width={103} height={32} />
        <span className="topbar__divider" aria-hidden="true" />
        <h1 className="topbar__title">Activity Forecast</h1>
      </header>

      <div className="layout">
        <aside className="sidebar">
          <p className="sidebar__lead">
            Search a city or town to see which of the next seven days suit skiing, surfing, outdoor
            sightseeing and indoor sightseeing — and why.
          </p>

          <SearchForm onSearch={handleSearch} isSearching={search.state.status === 'loading'} />

          <p className="visually-hidden" role="status" aria-live="polite">
            {statusMessage}
          </p>

          {search.state.status === 'loading' && (
            <section className="panel loading">
              <p>Looking up &ldquo;{query}&rdquo;…</p>
            </section>
          )}

          {search.state.status === 'error' && (
            <ErrorState
              error={search.state.error}
              onRetry={search.retry}
              title="Could not search for that place"
            />
          )}

          {searchResults && searchResults.length > 1 && (
            <LocationPicker
              locations={searchResults}
              selectedId={selected?.id ?? null}
              onSelect={handleSelect}
            />
          )}

          {forecast.state.status === 'success' && (
            <AssumptionsPanel
              assumptions={forecast.state.data.assumptions}
              generatedAt={formatGeneratedAt(forecast.state.data.generatedAt)}
            />
          )}

          <footer className="footer">
            <p>
              Scores are transparent heuristics for comparing days — decision support, not safety
              advice. Check official forecasts and avalanche bulletins before heading out.
            </p>
          </footer>
        </aside>

        <main className="content">
          {selected && (
            <section className="resolved" aria-live="polite">
              <h2 className="resolved__name">{formatLocation(selected)}</h2>
              <p className="resolved__meta">
                {selected.latitude.toFixed(3)}, {selected.longitude.toFixed(3)}
                {selected.elevation !== null && ` · ${Math.round(selected.elevation)} m elevation`}
                {selected.timezone && ` · ${selected.timezone}`}
              </p>
            </section>
          )}

          {forecast.state.status === 'loading' && <ForecastSkeleton />}

          {forecast.state.status === 'error' && (
            <ErrorState
              error={forecast.state.error}
              onRetry={forecast.retry}
              title="Could not build the forecast"
            />
          )}

          {forecast.state.status === 'success' && (
            <>
              <BestDaySummary bestDays={forecast.state.data.bestDays} />
              <ForecastTable
                days={forecast.state.data.days}
                bestDateByActivity={Object.fromEntries(
                  forecast.state.data.bestDays.map((b) => [b.activity, b.date]),
                )}
              />
            </>
          )}

          {forecast.state.status === 'idle' && (
            <>
              {searchResults && searchResults.length === 0 && <NoResultsState query={query} />}
              {searchResults && searchResults.length > 1 && (
                <ChooseLocationState count={searchResults.length} />
              )}
              {!searchResults && <EmptyState />}
            </>
          )}
        </main>
      </div>
    </div>
  );
}

function buildStatusMessage(
  status: string,
  resultCount: number | undefined,
  selected: Location | null,
): string {
  if (status === 'loading') return 'Searching for locations';
  if (status === 'error') return 'Search failed';
  if (resultCount === 0) return 'No locations found';
  if (selected) return `Showing forecast for ${formatLocation(selected)}`;
  if (resultCount && resultCount > 1) return `${resultCount} locations found, choose one`;
  return '';
}
