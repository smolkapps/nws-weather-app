import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertsList } from './components/AlertsList';
import { CurrentConditionsCard } from './components/CurrentConditionsCard';
import { ForecastList } from './components/ForecastList';
import { HeaderControls } from './components/HeaderControls';
import { HourlyForecast } from './components/HourlyForecast';
import { KalshiTempCard } from './components/KalshiTempCard';
import { SearchBar } from './components/SearchBar';
import { SkeletonCards } from './components/SkeletonCards';
import { I18nProvider, useI18n } from './i18n/I18nContext';
import {
  localePrivacyPath,
  type LocaleCode,
  type UnitSystem,
} from './i18n/locales';
import { buildDemoBundle, DEMO_LOCATION_LABEL } from './lib/demo';
import { nextForecastHigh } from './lib/forecast';
import { geocode, GeocodeServiceError } from './lib/geocode';
import { findKalshiTempMarket } from './lib/kalshi';
import {
  fetchWeatherBundle,
  NwsHttpError,
  NwsNoPointForecastError,
  type WeatherBundle,
} from './lib/nwsClient';

type Status = 'idle' | 'loading' | 'ready' | 'error';
type DemoReason = 'offline' | 'manual';

type ErrorState =
  | { kind: 'not_found'; query: string }
  | { kind: 'outside_us' }
  | { kind: 'no_point_forecast' }
  | { kind: 'service' }
  | { kind: 'network' }
  | { kind: 'geo_unsupported' }
  | { kind: 'geo_denied' }
  | { kind: 'generic' }
  | null;

const DEFAULT_QUERY = 'New York, NY';

function readUrlQuery(): string | null {
  try {
    const rawHash = window.location.hash.replace(/^#/, '');
    if (rawHash) {
      const hashQ = new URLSearchParams(rawHash).get('q')?.trim();
      if (hashQ) return hashQ;
    }
    const searchQ = new URLSearchParams(window.location.search).get('q')?.trim();
    if (searchQ) return searchQ;
  } catch {
    // Restricted contexts
  }
  return null;
}

function locationLabel(bundle: WeatherBundle): string {
  const { city, state } = bundle.location;
  return state ? `${city}, ${state}` : city;
}

/**
 * Store active search queries in the URL hash fragment (`#q=...`) so the
 * browser never sends searches or coordinates to the static web server, while
 * stripping any legacy `?q=` query parameter.
 */
function syncUrlQuery(query: string | null) {
  try {
    const path = window.location.pathname || '/';
    const params = new URLSearchParams(window.location.search);
    params.delete('q');
    const qs = params.toString();
    const searchPart = qs ? `?${qs}` : '';
    const hashPart = query ? `#q=${encodeURIComponent(query)}` : '';
    const nextUrl = `${path}${searchPart}${hashPart}`;
    const currentUrl = `${path}${window.location.search}${window.location.hash}`;
    if (currentUrl !== nextUrl) {
      window.history.replaceState(null, '', nextUrl);
    }
  } catch {
    // Restricted contexts
  }
}

function isAbortOrTimeout(e: unknown): boolean {
  return (
    typeof e === 'object' &&
    e !== null &&
    'name' in e &&
    ((e as { name?: string }).name === 'AbortError' ||
      (e as { name?: string }).name === 'TimeoutError')
  );
}

function classifyError(e: unknown): NonNullable<ErrorState> {
  if (e instanceof NwsNoPointForecastError) {
    return { kind: 'no_point_forecast' };
  }
  if (e instanceof NwsHttpError) {
    if (e.status === 404 && /\/points\//i.test(e.url)) {
      return { kind: 'outside_us' };
    }
    return { kind: 'service' };
  }
  if (e instanceof GeocodeServiceError) {
    return { kind: 'service' };
  }
  if (e instanceof TypeError || isAbortOrTimeout(e)) {
    return { kind: 'network' };
  }
  if (e instanceof Error && /NWS request failed:\s*404\b.*\/points\//i.test(e.message)) {
    return { kind: 'outside_us' };
  }
  return { kind: 'generic' };
}

function AppShell() {
  const { locale, t } = useI18n();
  const [status, setStatus] = useState<Status>('idle');
  const [errorState, setErrorState] = useState<ErrorState>(null);
  const [bundle, setBundle] = useState<WeatherBundle | null>(null);
  const [isDemo, setIsDemo] = useState(false);
  const [demoReason, setDemoReason] = useState<DemoReason>('manual');
  const [lastQuery, setLastQuery] = useState('');
  const [loadedQuery, setLoadedQuery] = useState<string | null>(null);
  const [searchBoxValue, setSearchBoxValue] = useState(() => {
    const q = readUrlQuery();
    return q && q !== DEFAULT_QUERY ? q : '';
  });
  const hasBundle = useRef(false);
  hasBundle.current = bundle !== null;
  const requestSeq = useRef(0);

  const showDemo = useCallback((reason: DemoReason = 'manual') => {
    requestSeq.current += 1;
    setBundle(buildDemoBundle());
    setIsDemo(true);
    setDemoReason(reason);
    setLoadedQuery(null);
    setStatus('ready');
    setErrorState(null);
  }, []);

  const search = useCallback(
    async (
      query: string,
      opts?: {
        auto?: boolean;
        defaultLoad?: boolean;
        migrateLegacySearch?: boolean;
      },
    ) => {
      const seq = ++requestSeq.current;
      setStatus('loading');
      setErrorState(null);
      setLastQuery(query);
      try {
        const geo = await geocode(query);
        if (seq !== requestSeq.current) return;
        if (!geo) {
          setStatus('error');
          setErrorState({ kind: 'not_found', query });
          return;
        }
        const result = await fetchWeatherBundle(geo.lat, geo.lon);
        if (seq !== requestSeq.current) return;
        setBundle(result);
        setIsDemo(false);
        setLoadedQuery(query);
        setStatus('ready');
        if (!opts?.defaultLoad || opts?.migrateLegacySearch) {
          syncUrlQuery(query);
        }
      } catch (e) {
        if (seq !== requestSeq.current) return;
        const classified = classifyError(e);
        if (
          opts?.auto &&
          !hasBundle.current &&
          classified.kind !== 'outside_us' &&
          classified.kind !== 'no_point_forecast'
        ) {
          showDemo('offline');
          return;
        }
        setStatus('error');
        setErrorState(classified);
      }
    },
    [showDemo],
  );

  const locate = useCallback(() => {
    if (!('geolocation' in navigator)) {
      requestSeq.current += 1;
      setStatus('error');
      setErrorState({ kind: 'geo_unsupported' });
      return;
    }
    const seq = ++requestSeq.current;
    setStatus('loading');
    setErrorState(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        if (seq !== requestSeq.current) return;
        // Round to 2 decimals (~1.1 km, well within one 2.5 km NWS grid cell).
        const lat = pos.coords.latitude.toFixed(2);
        const lon = pos.coords.longitude.toFixed(2);
        void search(`${lat},${lon}`);
      },
      () => {
        if (seq !== requestSeq.current) return;
        setStatus('error');
        setErrorState({ kind: 'geo_denied' });
      },
      { timeout: 10000 },
    );
  }, [search]);

  useEffect(() => {
    const urlQuery = readUrlQuery();
    const hasLegacySearch = new URLSearchParams(window.location.search).has('q');
    // Immediately strip legacy ?q= from the URL query string into #q= so a
    // failed lookup does not leave ?q= in the bar to be re-sent on refresh.
    if (hasLegacySearch) {
      syncUrlQuery(urlQuery);
    }
    void search(urlQuery ?? DEFAULT_QUERY, {
      auto: urlQuery === null,
      defaultLoad: urlQuery === null,
      migrateLegacySearch: hasLegacySearch,
    });
  }, [search]);

  useEffect(() => {
    function onHashChange() {
      const q = readUrlQuery();
      setSearchBoxValue(q && q !== DEFAULT_QUERY ? q : '');
      void search(q ?? DEFAULT_QUERY, {
        auto: q === null,
        defaultLoad: q === null,
      });
    }
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, [search]);

  useEffect(() => {
    const appName = t('appName');
    if (isDemo && bundle) {
      document.title = t('titleSample', { appName });
    } else if (bundle) {
      document.title = t('titleForecast', {
        location: locationLabel(bundle),
        appName,
      });
    } else {
      document.title = t('metaTitle');
    }
  }, [bundle, isDemo, locale, t]);

  const errorMessage = (() => {
    if (!errorState) return '';
    switch (errorState.kind) {
      case 'not_found':
        return t('errorNotFound', { query: errorState.query });
      case 'outside_us':
        return t('errorOutsideUs');
      case 'no_point_forecast':
        return t('errorNoPointForecast');
      case 'service':
        return t('errorService');
      case 'network':
        return t('errorNetwork');
      case 'geo_unsupported':
        return t('errorGeoUnsupported');
      case 'geo_denied':
        return t('errorGeoDenied');
      case 'generic':
        return t('errorGeneric');
    }
  })();

  const market = bundle
    ? findKalshiTempMarket(bundle.location.city, bundle.location.state)
    : null;
  const high = bundle ? nextForecastHigh(bundle.forecast) : null;
  const loading = status === 'loading';
  const currentLocationName = bundle ? locationLabel(bundle) : null;

  return (
    <main>
      <header className="app-header">
        <div className="header-row">
          <h1 className="brand-title">
            <svg
              className="brand-icon"
              viewBox="0 0 32 32"
              width="24"
              height="24"
              aria-hidden="true"
            >
              <circle cx="20" cy="11" r="5.5" fill="#ffb020" />
              <path
                d="M10.5 23.5h11a4.5 4.5 0 0 0 .6-8.96A6 6 0 0 0 10.4 13a4.75 4.75 0 0 0 .1 10.5Z"
                fill="currentColor"
              />
            </svg>
            <span>{t('appName')}</span>
          </h1>
          <HeaderControls
            shareQuery={loadedQuery}
            locationName={currentLocationName}
            isDemo={isDemo}
          />
        </div>
        <p className="header-lead">{t('headerSubtitle')}</p>
        <p className="coverage-note">
          {t('coverageNotice')} {t('analyticsNotice')}{' '}
          <a href={localePrivacyPath(locale)}>{t('privacyLink')}</a>.
        </p>
      </header>

      <SearchBar
        onSearch={search}
        onLocate={locate}
        loading={loading}
        initialValue={searchBoxValue}
      />

      <div className="sr-only" role="status" aria-live="polite">
        {loading
          ? t('srLoading')
          : bundle
            ? t('srLoaded', { location: locationLabel(bundle) })
            : ''}
      </div>

      {status === 'error' && (
        <div className="error" role="alert">
          <p>{errorMessage}</p>
          <div className="error-actions">
            {lastQuery && (
              <button type="button" onClick={() => void search(lastQuery)}>
                {t('tryAgain')}
              </button>
            )}
            <button
              type="button"
              className="secondary"
              onClick={() => showDemo('manual')}
            >
              {t('viewSampleData')}
            </button>
          </div>
        </div>
      )}

      {loading && !bundle && <SkeletonCards />}

      {isDemo && bundle && (
        <div className="demo-banner" role="status">
          <strong>{t('demoTitle')}</strong>{' '}
          {t(demoReason === 'offline' ? 'demoBody' : 'demoBodyManual', {
            location: DEMO_LOCATION_LABEL,
          })}{' '}
          <button
            type="button"
            onClick={() => void search(lastQuery || DEFAULT_QUERY)}
          >
            {t('retryLiveData')}
          </button>
        </div>
      )}

      {bundle && (
        <div
          className={loading ? 'results is-refreshing' : 'results'}
          aria-busy={loading}
        >
          <AlertsList
            alerts={bundle.alerts}
            timeZone={bundle.location.timeZone}
            unavailable={bundle.alertsUnavailable}
          />
          <CurrentConditionsCard
            location={bundle.location}
            current={bundle.current}
          />
          {market && (
            <KalshiTempCard
              market={market}
              forecastHigh={high}
              timeZone={bundle.location.timeZone}
            />
          )}
          <HourlyForecast
            periods={bundle.hourly}
            timeZone={bundle.location.timeZone}
          />
          <ForecastList
            periods={bundle.forecast}
            timeZone={bundle.location.timeZone}
          />
        </div>
      )}

      <footer className="app-footer">
        <p>
          {t('footerSources')}{' '}
          <a href="https://www.weather.gov/documentation/services-web-api">
            weather.gov
          </a>{' '}
          ·{' '}
          <a href="https://www.openstreetmap.org/copyright">
            © OpenStreetMap contributors
          </a>{' '}
          · <a href="https://kalshi.com">kalshi.com</a>
        </p>
        <p>
          {t('footerSafety')}{' '}
          <a href="https://github.com/smolkapps/nws-weather-app">GitHub</a> ·{' '}
          <a href={localePrivacyPath(locale)}>{t('privacyLink')}</a>
        </p>
      </footer>
    </main>
  );
}

export function App({
  initialLocale,
  initialUnits,
}: {
  initialLocale?: LocaleCode;
  initialUnits?: UnitSystem;
} = {}) {
  return (
    <I18nProvider initialLocale={initialLocale} initialUnits={initialUnits}>
      <AppShell />
    </I18nProvider>
  );
}
