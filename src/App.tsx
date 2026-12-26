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
import { todaysHighF } from './lib/forecast';
import { geocode } from './lib/geocode';
import { findKalshiTempMarket } from './lib/kalshi';
import { fetchWeatherBundle, type WeatherBundle } from './lib/nwsClient';

type Status = 'idle' | 'loading' | 'ready' | 'error';

type ErrorState =
  | { kind: 'not_found'; query: string }
  | { kind: 'outside_us' }
  | { kind: 'network' }
  | { kind: 'geo_unsupported' }
  | { kind: 'geo_denied' }
  | { kind: 'generic'; message?: string }
  | null;

const DEFAULT_QUERY = 'New York, NY';

function initialQuery(): string {
  const q = new URLSearchParams(window.location.search).get('q');
  return q?.trim() || DEFAULT_QUERY;
}

function locationLabel(bundle: WeatherBundle): string {
  const { city, state } = bundle.location;
  return state ? `${city}, ${state}` : city;
}

function syncUrl(query: string) {
  try {
    const params = new URLSearchParams(window.location.search);
    params.set('q', query);
    const path = window.location.pathname || '/';
    window.history.replaceState(null, '', `${path}?${params.toString()}`);
  } catch {
    // Restricted contexts
  }
}

function classifyError(e: unknown): ErrorState {
  if (e instanceof TypeError) {
    return { kind: 'network' };
  }
  if (e instanceof Error) {
    if (/NWS request failed:\s*404\b.*\/points\//i.test(e.message)) {
      return { kind: 'outside_us' };
    }
    return { kind: 'generic', message: e.message };
  }
  return { kind: 'generic' };
}

function AppShell() {
  const { locale, t } = useI18n();
  const [status, setStatus] = useState<Status>('idle');
  const [errorState, setErrorState] = useState<ErrorState>(null);
  const [bundle, setBundle] = useState<WeatherBundle | null>(null);
  const [isDemo, setIsDemo] = useState(false);
  const [lastQuery, setLastQuery] = useState('');
  const hasBundle = useRef(false);
  hasBundle.current = bundle !== null;

  const showDemo = useCallback(() => {
    setBundle(buildDemoBundle());
    setIsDemo(true);
    setStatus('ready');
    setErrorState(null);
  }, []);

  const search = useCallback(
    async (query: string, opts?: { auto?: boolean }) => {
      setStatus('loading');
      setErrorState(null);
      setLastQuery(query);
      try {
        const geo = await geocode(query);
        if (!geo) {
          setStatus('error');
          setErrorState({ kind: 'not_found', query });
          return;
        }
        const result = await fetchWeatherBundle(geo.lat, geo.lon);
        setBundle(result);
        setIsDemo(false);
        setStatus('ready');
        syncUrl(query);
      } catch (e) {
        if (opts?.auto && !hasBundle.current) {
          showDemo();
          return;
        }
        setStatus('error');
        setErrorState(classifyError(e));
      }
    },
    [showDemo],
  );

  const locate = useCallback(() => {
    if (!('geolocation' in navigator)) {
      setStatus('error');
      setErrorState({ kind: 'geo_unsupported' });
      return;
    }
    setStatus('loading');
    setErrorState(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        void search(
          `${pos.coords.latitude.toFixed(4)},${pos.coords.longitude.toFixed(4)}`,
        );
      },
      () => {
        setStatus('error');
        setErrorState({ kind: 'geo_denied' });
      },
      { timeout: 10000 },
    );
  }, [search]);

  useEffect(() => {
    void search(initialQuery(), { auto: true });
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
      case 'network':
        return t('errorNetwork');
      case 'geo_unsupported':
        return t('errorGeoUnsupported');
      case 'geo_denied':
        return t('errorGeoDenied');
      case 'generic':
        return locale === 'en' && errorState.message
          ? errorState.message
          : t('errorGeneric');
    }
  })();

  const market = bundle
    ? findKalshiTempMarket(bundle.location.city, bundle.location.state)
    : null;
  const high = bundle ? todaysHighF(bundle.forecast) : null;
  const loading = status === 'loading';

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
          <HeaderControls />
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
        initialValue={initialQuery() === DEFAULT_QUERY ? '' : initialQuery()}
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
            <button type="button" className="secondary" onClick={showDemo}>
              {t('viewSampleData')}
            </button>
          </div>
        </div>
      )}

      {loading && !bundle && <SkeletonCards />}

      {isDemo && bundle && (
        <div className="demo-banner" role="status">
          <strong>{t('demoTitle')}</strong>{' '}
          {t('demoBody', { location: DEMO_LOCATION_LABEL })}{' '}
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
          />
          <CurrentConditionsCard
            location={bundle.location}
            current={bundle.current}
          />
          {market && <KalshiTempCard market={market} forecastHighF={high} />}
          <HourlyForecast
            periods={bundle.hourly}
            timeZone={bundle.location.timeZone}
          />
          <ForecastList periods={bundle.forecast} />
        </div>
      )}

      <footer className="app-footer">
        <p>
          {t('footerSources')}{' '}
          <a href="https://www.weather.gov/documentation/services-web-api">
            weather.gov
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
