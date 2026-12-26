import { useEffect, useState } from 'react';
import { useI18n } from '../i18n/I18nContext';

interface Props {
  onSearch: (query: string) => void;
  /** Called when the user asks to use their device location. */
  onLocate?: () => void;
  loading: boolean;
  /** Prefill (e.g. from a shared #q= or ?q= link). */
  initialValue?: string;
}

const EXAMPLES = [
  'New York, NY',
  'Chicago, IL',
  'Denver, CO',
  'Austin, TX',
  'Miami, FL',
  'San Juan, PR',
];

export function SearchBar({ onSearch, onLocate, loading, initialValue }: Props) {
  const { t } = useI18n();
  const [value, setValue] = useState(initialValue ?? '');

  useEffect(() => {
    setValue(initialValue ?? '');
  }, [initialValue]);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const q = value.trim();
    if (q) onSearch(q);
  }

  return (
    <div>
      <form className="search-form" onSubmit={submit} role="search">
        <input
          type="text"
          aria-label={t('searchInputAria')}
          placeholder={t('searchPlaceholder')}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          autoComplete="off"
          enterKeyHint="search"
        />
        <button type="submit" aria-busy={loading}>
          {loading ? t('searchLoading') : t('searchSubmit')}
        </button>
      </form>
      <div className="examples">
        {onLocate && (
          <button
            type="button"
            className="locate-btn"
            onClick={onLocate}
          >
            <svg
              viewBox="0 0 24 24"
              width="14"
              height="14"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <circle cx="12" cy="12" r="7" />
              <circle cx="12" cy="12" r="2" />
              <path d="M12 2v3M12 19v3M2 12h3M19 12h3" />
            </svg>
            <span>{t('useMyLocation')}</span>
          </button>
        )}
        {EXAMPLES.map((ex) => (
          <button
            key={ex}
            type="button"
            dir="ltr"
            onClick={() => {
              setValue(ex);
              onSearch(ex);
            }}
          >
            {ex}
          </button>
        ))}
      </div>
    </div>
  );
}
