import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { App } from '../App';
import { clearGeocodeCache } from '../lib/geocode';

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

// A point response whose relative location is "New York, NY" so the Kalshi
// card renders. We clone the real fixture and override the city/state.
const nycPoint = structuredClone(pointFixture) as typeof pointFixture;
nycPoint.properties.relativeLocation.properties.city = 'New York';
nycPoint.properties.relativeLocation.properties.state = 'NY';

function installFetchMock(
  overrides: Record<string, () => Promise<Response>> = {},
) {
  const impl = vi.fn(async (url: string) => {
    for (const [needle, handler] of Object.entries(overrides)) {
      if (url.includes(needle)) return handler();
    }
    if (url.includes('nominatim.openstreetmap.org')) {
      return json([
        {
          lat: '47.6038',
          lon: '-122.3301',
          display_name: 'Seattle, WA',
        },
      ]);
    }
    if (url.includes('api.zippopotam.us')) {
      return json({
        'post code': '10001',
        places: [
          {
            'place name': 'New York',
            'state abbreviation': 'NY',
            latitude: '40.7484',
            longitude: '-73.9967',
          },
        ],
      });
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

afterEach(() => {
  clearGeocodeCache();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.useRealTimers();
  window.localStorage.clear();
  window.history.replaceState(null, '', '/');
});

describe('<App /> end to end (mocked fetch)', () => {
  it('loads the default location and renders forecast, conditions, alerts, and Kalshi card', async () => {
    installFetchMock();
    render(<App />);

    await waitFor(() =>
      expect(
        screen.getByRole('heading', { name: /New York, NY/i }),
      ).toBeInTheDocument(),
    );

    const currentRegion = screen.getByRole('region', {
      name: /Current conditions/i,
    });
    expect(within(currentRegion).getAllByText('80°F').length).toBeGreaterThan(0);
    expect(currentRegion.querySelector('.current-temp')?.textContent).toBe(
      '80°F',
    );

    expect(
      screen.getByRole('region', { name: /Multi-day forecast/i }),
    ).toBeInTheDocument();
    expect(screen.getByText('This Afternoon')).toBeInTheDocument();

    expect(screen.getByText(/Active alerts \(3\)/i)).toBeInTheDocument();

    expect(
      screen.getByRole('heading', {
        name: /New York temperature market on Kalshi/i,
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('link', {
        name: /View the New York temperature market on Kalshi/i,
      }),
    ).toBeInTheDocument();
    // No fabricated bucket ladder
    expect(document.querySelectorAll('.bucket').length).toBe(0);
  });

  it('reveals the hourly strip starting at the current hour, past hours dropped', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-06-21T17:30:00-04:00'));

    installFetchMock();
    render(<App />);

    const region = await screen.findByRole('region', {
      name: /Hourly forecast/i,
    });

    const toggle = within(region).getByRole('button', { name: /Hourly forecast/i });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(within(region).queryByRole('list')).not.toBeInTheDocument();

    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(within(region).getByRole('list')).toBeInTheDocument();

    const labels = within(region)
      .getAllByRole('listitem')
      .map((li) => li.querySelector('.hour-time')?.textContent);
    expect(labels[0]).toBe('5 PM');
    expect(within(region).queryByText('2 PM')).not.toBeInTheDocument();
    expect(within(region).queryByText('3 PM')).not.toBeInTheDocument();
    expect(within(region).queryByText('4 PM')).not.toBeInTheDocument();
  });

  it('shows an error when geocoding finds nothing and does not poison the Share URL', async () => {
    installFetchMock({
      'nominatim.openstreetmap.org': async () => json([]),
    });
    const writeText = vi.fn(async () => {});
    vi.stubGlobal('navigator', {
      ...navigator,
      share: undefined,
      clipboard: { writeText },
    });

    render(<App />);
    await screen.findByRole('heading', { name: /New York, NY/i });

    fireEvent.change(screen.getByRole('textbox'), {
      target: { value: 'London, UK' },
    });
    fireEvent.click(screen.getByRole('button', { name: /get forecast/i }));

    await waitFor(() =>
      expect(screen.getByText(/Could not find/i)).toBeInTheDocument(),
    );

    fireEvent.click(
      screen.getByRole('button', { name: /share a link to this forecast/i }),
    );
    await waitFor(() =>
      expect(writeText).toHaveBeenCalledWith(
        `${window.location.origin}/#q=New%20York%2C%20NY`,
      ),
    );
  });

  it('stores active search queries in #q= hash and migrates legacy ?q= links', async () => {
    window.history.replaceState(null, '', '/?q=Seattle%2C%20WA');
    installFetchMock();
    render(<App />);

    await screen.findByRole('heading', { name: /New York, NY/i });
    expect(window.location.search).toBe('');
    expect(window.location.hash).toBe('#q=Seattle%2C%20WA');
  });

  it('scrubs legacy ?q= from the URL even when the lookup fails', async () => {
    window.history.replaceState(null, '', '/?q=Toronto%2C%20Canada');
    installFetchMock({
      'nominatim.openstreetmap.org': async () => json([]),
    });
    render(<App />);

    await screen.findByRole('alert');
    expect(window.location.search).toBe('');
    expect(window.location.hash).toBe('#q=Toronto%2C%20Canada');
  });

  it('loads the new city and updates the search box when #q= changes in an open tab', async () => {
    const miamiPoint = structuredClone(pointFixture) as typeof pointFixture;
    miamiPoint.properties.relativeLocation.properties.city = 'Miami';
    miamiPoint.properties.relativeLocation.properties.state = 'FL';

    installFetchMock({
      '/points/25.7617,-80.1918': async () => json(miamiPoint),
    });
    render(<App />);

    await screen.findByRole('heading', { name: /New York, NY/i });

    act(() => {
      window.location.hash = '#q=Miami%2C%20FL';
      window.dispatchEvent(new Event('hashchange'));
    });

    await screen.findByRole('heading', { name: /Miami, FL/i });
    expect((screen.getByRole('textbox') as HTMLInputElement).value).toBe(
      'Miami, FL',
    );
  });

  it('includes linked OpenStreetMap contributor attribution in the footer', async () => {
    installFetchMock();
    render(<App />);
    await screen.findByRole('heading', { name: /New York, NY/i });

    const osmLink = screen.getByRole('link', {
      name: /OpenStreetMap contributors/i,
    });
    expect(osmLink).toHaveAttribute(
      'href',
      'https://www.openstreetmap.org/copyright',
    );
  });

  it('shows a clear localized error when NWS returns forecast: null (e.g. American Samoa)', async () => {
    const samoaPoint = structuredClone(pointFixture) as Record<string, unknown>;
    const props = samoaPoint.properties as Record<string, unknown>;
    props.forecast = null;
    props.forecastHourly = null;
    props.observationStations = null;

    window.history.replaceState(null, '', '/#q=-14.2781,-170.7025');
    installFetchMock({
      '/points/': async () => json(samoaPoint),
    });

    render(<App />);
    const alert = await screen.findByRole('alert');
    expect(within(alert).getByText(/doesn't publish a point forecast/i)).toBeInTheDocument();
  });

  it('shows an alerts-unavailable warning when /alerts/active fails', async () => {
    installFetchMock({
      '/alerts/active': async () =>
        new Response('down', { status: 503, statusText: 'Unavailable' }),
    });
    render(<App />);

    await screen.findByRole('heading', { name: /New York, NY/i });
    expect(
      screen.getByText(/Active NWS weather alerts couldn't be loaded/i),
    ).toBeInTheDocument();
  });

  it('uses alert ends time instead of bulletin expires when ends is present', async () => {
    const alertsWithEnds = {
      type: 'FeatureCollection',
      features: [
        {
          properties: {
            id: 'ends-test',
            event: 'Winter Storm Warning',
            severity: 'Severe',
            certainty: 'Observed',
            urgency: 'Expected',
            headline: 'Winter Storm Warning',
            description: 'Heavy snow.',
            instruction: null,
            areaDesc: 'New York, NY',
            onset: '2026-12-26T10:00:00-05:00',
            ends: '2026-12-28T18:00:00-05:00',
            expires: '2026-12-26T22:00:00-05:00',
          },
        },
      ],
    };
    installFetchMock({
      '/alerts/active': async () => json(alertsWithEnds),
    });
    render(<App />);

    await screen.findByText(/Winter Storm Warning/i);
    // Dec 28 (event ends), NOT Dec 26 (bulletin expires)
    expect(screen.getByText(/Dec 28/i)).toBeInTheDocument();
  });

  it('rounds browser geolocation to 2 decimals and ignores stale geolocation callbacks after a newer search', async () => {
    const fetchSpy = installFetchMock();
    let geoSuccess: ((pos: GeolocationPosition) => void) | null = null;
    vi.stubGlobal('navigator', {
      ...navigator,
      geolocation: {
        getCurrentPosition: vi.fn((ok) => {
          geoSuccess = ok;
        }),
      },
    });

    render(<App />);
    await screen.findByRole('heading', { name: /New York, NY/i });

    // Start geolocation, then supersede it immediately with Denver chip
    fireEvent.click(screen.getByRole('button', { name: /use my location/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Denver, CO' }));

    // Stale geolocation fires late — must be ignored!
    act(() => {
      geoSuccess!({
        coords: { latitude: 37.774929, longitude: -122.419416 },
      } as GeolocationPosition);
    });

    await waitFor(() =>
      expect(window.location.hash).toBe('#q=Denver%2C%20CO'),
    );
    expect(
      fetchSpy.mock.calls.some(([u]) => String(u).includes('/points/37.77,-122.42')),
    ).toBe(false);

    // Fresh geolocation call rounds to 2 decimals (~1.1 km)
    fireEvent.click(screen.getByRole('button', { name: /use my location/i }));
    act(() => {
      geoSuccess!({
        coords: { latitude: 37.774929, longitude: -122.419416 },
      } as GeolocationPosition);
    });

    await waitFor(() =>
      expect(
        fetchSpy.mock.calls.some(([u]) => String(u).includes('/points/37.77,-122.42')),
      ).toBe(true),
    );
    expect(window.location.hash).toBe('#q=37.77%2C-122.42');
  });

  it('falls back to bundled sample data when the initial load cannot reach the network', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new TypeError('Failed to fetch');
      }),
    );

    render(<App />);

    await waitFor(() =>
      expect(screen.getByText('Sample data.')).toBeInTheDocument(),
    );
    expect(
      screen.getByText(/Live forecasts are unreachable right now/i),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: /New York, NY/i }),
    ).toBeInTheDocument();
  });

  it('offers sample data from the error state with manual sample copy', async () => {
    installFetchMock();
    render(<App />);
    await screen.findByRole('heading', { name: /New York, NY/i });

    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new TypeError('Failed to fetch');
      }),
    );

    fireEvent.change(screen.getByRole('textbox'), {
      target: { value: 'Denver, CO' },
    });
    fireEvent.click(screen.getByRole('button', { name: /get forecast/i }));

    await screen.findByRole('alert');
    expect(
      screen.getByText(/could not reach the weather service/i),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /view sample data/i }));
    expect(await screen.findByText('Sample data.')).toBeInTheDocument();
    expect(
      screen.getByText(/Showing a saved forecast for New York, NY/i),
    ).toBeInTheDocument();
  });
});
