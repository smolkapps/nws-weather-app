import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { App } from '../App';
import { ALL_CATALOGS, getCatalog } from '../i18n/catalog';
import enCatalog from '../i18n/locales/en.json';
import { POLICY_REVISION, SUPPORTED_LOCALES } from '../i18n/locales';

import pointFixture from '../lib/fixtures/point.json';
import forecastFixture from '../lib/fixtures/forecast.json';
import hourlyFixture from '../lib/fixtures/hourly.json';
import observationFixture from '../lib/fixtures/observation.json';
import stationsFixture from '../lib/fixtures/stations.json';
import alertsFixture from '../lib/fixtures/alerts.json';

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

const nycPoint = structuredClone(pointFixture) as typeof pointFixture;
nycPoint.properties.relativeLocation.properties.city = 'New York';
nycPoint.properties.relativeLocation.properties.state = 'NY';

function installFetchMock() {
  const impl = vi.fn(async (url: string) => {
    if (url.includes('geocoding.geo.census.gov')) {
      return json({
        result: {
          addressMatches: [
            {
              matchedAddress: 'NEW YORK, NY',
              coordinates: { x: -74.006, y: 40.7128 },
            },
          ],
        },
      });
    }
    if (url.includes('/points/35.6762,139.6503')) {
      return new Response('Not Found', { status: 404, statusText: 'Not Found' });
    }
    if (url.includes('/points/')) return json(nycPoint);
    if (url.includes('/forecast/hourly')) return json(hourlyFixture);
    if (url.includes('/forecast')) return json(forecastFixture);
    if (url.includes('/stations') && !url.includes('observations'))
      return json(stationsFixture);
    if (url.includes('/observations/latest')) return json(observationFixture);
    if (url.includes('/alerts/active')) return json(alertsFixture);
    throw new Error(`unexpected url: ${url}`);
  });
  vi.stubGlobal('fetch', impl);
  return impl;
}

function placeholders(s: string): string[] {
  return [...s.matchAll(/\{[a-zA-Z0-9_]+\}/g)].map((m) => m[0]).sort();
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  window.localStorage.clear();
  window.history.replaceState(null, '', '/');
  document.documentElement.lang = 'en';
  document.documentElement.dir = 'ltr';
});

describe('23-locale catalog parity & capability truthfulness', () => {
  const enKeys = Object.keys(enCatalog).sort();

  it('ships all 23 required locales with 100% key, placeholder, and policy_revision parity', () => {
    expect(SUPPORTED_LOCALES.map((l) => l.code)).toEqual([
      'en', 'es', 'es-MX', 'pt-BR', 'fr', 'de', 'it', 'nl', 'ja', 'ko',
      'zh-Hans', 'zh-Hant', 'ru', 'uk', 'pl', 'tr', 'ar', 'he',
      'hi', 'id', 'vi', 'th', 'my',
    ]);

    for (const loc of SUPPORTED_LOCALES) {
      const cat = ALL_CATALOGS[loc.code];
      expect(cat, `missing catalog for ${loc.code}`).toBeDefined();
      expect(Object.keys(cat!).sort(), `key mismatch in ${loc.code}`).toEqual(enKeys);
      expect(cat!._policyRevision).toBe(POLICY_REVISION);

      for (const [k, enVal] of Object.entries(enCatalog)) {
        if (k.startsWith('_')) continue;
        const val = cat![k];
        expect(val.trim().length, `empty ${loc.code}.${k}`).toBeGreaterThan(0);
        expect(placeholders(val), `placeholder mismatch ${loc.code}.${k}`).toEqual(
          placeholders(enVal),
        );
      }

      // Layer-1 Capability Truthfulness: every locale discloses api.weather.gov / NWS U.S. scope
      expect(cat!.coverageNotice).toMatch(/api\.weather\.gov|NWS/i);
      expect(cat!.errorOutsideUs).toMatch(/api\.weather\.gov|NWS/i);
    }
  });

  it('enforces Taiwan zh-Hant meteorology terms (氣象預報 / 降雨機率 / 體感溫度)', async () => {
    const zhHant = getCatalog('zh-Hant');
    expect(zhHant.forecastTitle).toContain('氣象預報');
    expect(zhHant.precipProb).toContain('降雨機率');
    expect(zhHant.feelsLike).toContain('體感溫度');

    installFetchMock();
    render(<App initialLocale="zh-Hant" />);

    await waitFor(() =>
      expect(screen.getByRole('heading', { name: /New York, NY/i })).toBeInTheDocument(),
    );
    expect(screen.getByText('氣象預報')).toBeInTheDocument();
    expect(screen.getByText('體感溫度')).toBeInTheDocument();
    expect(screen.getAllByText(/降雨機率/).length).toBeGreaterThan(0);
    // Metric default for zh-Hant: 80°F -> 27°C
    expect(document.querySelector('.current-temp')?.textContent).toBe('27°C');
  });

  it('applies RTL dir="rtl" for Arabic and Hebrew while isolating numbers in dir="ltr" + tabular-nums', async () => {
    installFetchMock();
    const { unmount } = render(<App initialLocale="ar" />);

    await waitFor(() =>
      expect(screen.getByRole('heading', { name: /New York, NY/i })).toBeInTheDocument(),
    );
    expect(document.documentElement.lang).toBe('ar');
    expect(document.documentElement.dir).toBe('rtl');

    const currentTemp = document.querySelector('.current-temp');
    expect(currentTemp).toHaveAttribute('dir', 'ltr');
    expect(currentTemp?.className).toContain('tabular-nums');
    expect(currentTemp?.textContent).toBe('27°C');

    const hitBucket = document.querySelector('.bucket.hit');
    expect(hitBucket).toHaveAttribute('dir', 'ltr');
    unmount();

    installFetchMock();
    render(<App initialLocale="he" />);
    await waitFor(() => expect(document.documentElement.dir).toBe('rtl'));
    expect(document.documentElement.lang).toBe('he');
  });

  it('renders Burmese (my), switches units (°F/mph <-> °C/km/h), and switches language via SVG globe picker', async () => {
    installFetchMock();
    render(<App />);

    await waitFor(() =>
      expect(document.querySelector('.current-temp')?.textContent).toBe('80°F'),
    );

    // Toggle units from °F to °C in English
    fireEvent.click(screen.getByRole('button', { name: /°C · km\/h/i }));
    expect(document.querySelector('.current-temp')?.textContent).toBe('27°C');

    // Switch language to Burmese (my) via accessible globe <select>
    const picker = screen.getByRole('combobox');
    fireEvent.change(picker, { target: { value: 'my' } });
    expect(document.documentElement.lang).toBe('my');
    expect(window.location.pathname).toBe('/my/');
    expect(screen.getByText(getCatalog('my').forecastTitle)).toBeInTheDocument();
  });

  it('surfaces localized capability-truthful error when coordinates fall outside NWS U.S. coverage', async () => {
    installFetchMock();
    render(<App initialLocale="ja" />);

    await screen.findByRole('heading', { name: /New York, NY/i });
    fireEvent.change(screen.getByRole('textbox'), {
      target: { value: '35.6762,139.6503' },
    });
    fireEvent.click(screen.getByRole('button', { name: getCatalog('ja').searchSubmit }));

    const alert = await screen.findByRole('alert');
    expect(within(alert).getByText(/api\.weather\.gov/i)).toBeInTheDocument();
  });
});
