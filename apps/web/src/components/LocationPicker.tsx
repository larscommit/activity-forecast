import type { Location } from '@activity-forecast/shared';

interface LocationPickerProps {
  locations: Location[];
  selectedId: string | null;
  onSelect: (location: Location) => void;
}

export function formatLocation(location: Location): string {
  return [location.name, location.admin1, location.country].filter(Boolean).join(', ');
}

export function LocationPicker({ locations, selectedId, onSelect }: LocationPickerProps) {
  if (locations.length <= 1) return null;

  return (
    <section className="panel" aria-labelledby="matches-heading">
      <h2 className="panel__title" id="matches-heading">
        {locations.length} places match — which did you mean?
      </h2>
      <ul className="matches">
        {locations.map((location) => {
          const isSelected = location.id === selectedId;
          return (
            <li key={location.id}>
              <button
                type="button"
                className={`matches__item ${isSelected ? 'matches__item--selected' : ''}`}
                aria-pressed={isSelected}
                onClick={() => onSelect(location)}
              >
                <span className="matches__name">{formatLocation(location)}</span>
                <span className="matches__meta">
                  {location.latitude.toFixed(2)}, {location.longitude.toFixed(2)}
                  {location.elevation !== null && ` · ${Math.round(location.elevation)} m`}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
