import { useState, type FormEvent } from 'react';

interface SearchFormProps {
  onSearch: (query: string) => void;
  isSearching: boolean;
}

export function SearchForm({ onSearch, isSearching }: SearchFormProps) {
  const [value, setValue] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const trimmed = value.trim();
    if (trimmed.length === 0) {
      setValidationError('Enter a city or town name to search.');
      return;
    }
    setValidationError(null);
    onSearch(trimmed);
  }

  return (
    <form className="search" onSubmit={handleSubmit} role="search">
      <label className="search__label" htmlFor="location-query">
        City or town
      </label>
      <div className="search__row">
        <input
          id="location-query"
          className="search__input"
          type="text"
          name="location"
          value={value}
          autoComplete="off"
          placeholder="e.g. Chamonix, Lisbon, Reykjavík"
          aria-describedby="search-hint"
          aria-invalid={validationError !== null}
          onChange={(event) => {
            setValue(event.target.value);
            if (validationError) setValidationError(null);
          }}
        />
        <button className="button button--primary" type="submit" disabled={isSearching}>
          {isSearching ? 'Searching…' : 'Search'}
        </button>
      </div>
      <p className="search__hint" id="search-hint">
        We&rsquo;ll rank the next seven days for skiing, surfing and sightseeing.
      </p>
      {validationError && (
        <p className="search__error" role="alert">
          {validationError}
        </p>
      )}
    </form>
  );
}
