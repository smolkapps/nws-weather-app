// NWS API client. Orchestrates the multi-step NWS flow:
//   /points/{lat},{lon}  ->  forecast + hourly + stations URLs
//   GET forecastUrl       ->  7-day periods
//   GET hourlyUrl         ->  hour-by-hour periods
//   GET stationsUrl       ->  first station id
//   GET station latest obs->  current conditions
//   /alerts/active?point  ->  active alerts
//
// All network goes through an injectable `fetch` so it can be tested with a
// stub. The NWS API requires a descriptive User-Agent.

import {
  listStations,
  normalizeAlerts,
  normalizeForecast,
  normalizeHourly,
  normalizeObservation,
  normalizePoint,
} from './normalize';
import type {
  CurrentConditions,
  ForecastPeriod,
  HourlyPeriod,
  Location,
  NwsAlertsResponse,
  NwsForecastResponse,
  NwsObservationResponse,
  NwsPointResponse,
  NwsStationsResponse,
  WeatherAlert,
} from './types';

export type FetchLike = (
  input: string,
  init?: RequestInit,
) => Promise<Response>;

const NWS_BASE = 'https://api.weather.gov';
const NWS_TIMEOUT_MS = 12000;
const OBSERVATION_BUDGET_MS = 7000;
const OBSERVATION_PER_STATION_MS = 3500;

// NWS asks for a User-Agent that identifies the app and a contact. This is sent
// on every request. (Browsers ignore attempts to override User-Agent, but NWS
// also accepts requests without it; we still send it where the runtime allows.)
const USER_AGENT = 'nws-weather-app (github.com/smolkapps/nws-weather-app)';

const DEFAULT_HEADERS: Record<string, string> = {
  Accept: 'application/geo+json,application/ld+json,application/json',
  'User-Agent': USER_AGENT,
};

export class NwsHttpError extends Error {
  readonly status: number;
  readonly url: string;

  constructor(status: number, statusText: string, url: string) {
    super(`NWS request failed: ${status} ${statusText} (${url})`);
    this.name = 'NwsHttpError';
    this.status = status;
    this.url = url;
  }
}

export class NwsNoPointForecastError extends Error {
  readonly location: Location;

  constructor(location: Location) {
    super(
      `NWS does not publish a point forecast for ${location.city}${location.state ? `, ${location.state}` : ''}`,
    );
    this.name = 'NwsNoPointForecastError';
    this.location = location;
  }
}

export interface WeatherBundle {
  location: Location;
  forecast: ForecastPeriod[];
  hourly: HourlyPeriod[];
  current: CurrentConditions | null;
  alerts: WeatherAlert[];
  /** True when /alerts/active failed, so the UI warns instead of showing silence. */
  alertsUnavailable?: boolean;
}

async function getJson<T>(
  url: string,
  fetchImpl: FetchLike,
  timeoutMs = NWS_TIMEOUT_MS,
): Promise<T> {
  const init: RequestInit = { headers: DEFAULT_HEADERS };
  if (
    timeoutMs > 0 &&
    typeof AbortSignal !== 'undefined' &&
    typeof AbortSignal.timeout === 'function'
  ) {
    init.signal = AbortSignal.timeout(timeoutMs);
  }
  const res = await fetchImpl(url, init);
  if (!res.ok) {
    throw new NwsHttpError(res.status, res.statusText, url);
  }
  return (await res.json()) as T;
}

/** Build the /points URL. NWS rejects more than 4 decimals of precision. */
export function buildPointUrl(lat: number, lon: number): string {
  const round = (n: number) => Math.round(n * 10000) / 10000;
  return `${NWS_BASE}/points/${round(lat)},${round(lon)}`;
}

export function buildAlertsUrl(lat: number, lon: number): string {
  const round = (n: number) => Math.round(n * 10000) / 10000;
  return `${NWS_BASE}/alerts/active?point=${round(lat)},${round(lon)}`;
}

export async function fetchLocation(
  lat: number,
  lon: number,
  fetchImpl: FetchLike = fetch,
): Promise<Location> {
  const data = await getJson<NwsPointResponse>(buildPointUrl(lat, lon), fetchImpl);
  return normalizePoint(data, lat, lon);
}

export async function fetchForecast(
  loc: Location,
  fetchImpl: FetchLike = fetch,
): Promise<ForecastPeriod[]> {
  if (!loc.forecastUrl) {
    throw new NwsNoPointForecastError(loc);
  }
  const data = await getJson<NwsForecastResponse>(loc.forecastUrl, fetchImpl);
  return normalizeForecast(data);
}

export async function fetchHourly(
  loc: Location,
  fetchImpl: FetchLike = fetch,
): Promise<HourlyPeriod[]> {
  if (!loc.hourlyUrl) return [];
  const data = await getJson<NwsForecastResponse>(loc.hourlyUrl, fetchImpl);
  return normalizeHourly(data);
}

export async function fetchCurrentConditions(
  loc: Location,
  fetchImpl: FetchLike = fetch,
): Promise<CurrentConditions | null> {
  if (!loc.stationsUrl) return null;
  const deadline = Date.now() + OBSERVATION_BUDGET_MS;
  const stationsRes = await getJson<NwsStationsResponse>(
    loc.stationsUrl,
    fetchImpl,
    OBSERVATION_BUDGET_MS,
  );
  const candidates = listStations(stationsRes, 3);
  if (candidates.length === 0) return null;

  for (const station of candidates) {
    const remaining = deadline - Date.now();
    if (remaining <= 0) break;
    const obsUrl = `${NWS_BASE}/stations/${station.id}/observations/latest`;
    try {
      const obs = await getJson<NwsObservationResponse>(
        obsUrl,
        fetchImpl,
        Math.min(remaining, OBSERVATION_PER_STATION_MS),
      );
      const normalized = normalizeObservation(obs, station.id, station.name);
      if (normalized.temperatureF !== null) {
        return normalized;
      }
    } catch {
      // Try next nearby station if this one errors or times out.
    }
  }
  // If no nearby station reported a temperature, return null so the UI shows
  // the clear unavailable message instead of a grid of "--" placeholders.
  return null;
}

export async function fetchAlerts(
  lat: number,
  lon: number,
  fetchImpl: FetchLike = fetch,
): Promise<WeatherAlert[]> {
  const data = await getJson<NwsAlertsResponse>(
    buildAlertsUrl(lat, lon),
    fetchImpl,
  );
  return normalizeAlerts(data);
}

/**
 * Fetch the full weather bundle for a coordinate. The point forecast is
 * required (some territories such as American Samoa return forecast: null);
 * current conditions, hourly, and alerts are best-effort so a station or
 * alerts hiccup does not blank the forecast, while surfacing alertsUnavailable.
 */
export async function fetchWeatherBundle(
  lat: number,
  lon: number,
  fetchImpl: FetchLike = fetch,
): Promise<WeatherBundle> {
  const location = await fetchLocation(lat, lon, fetchImpl);
  if (!location.forecastUrl) {
    throw new NwsNoPointForecastError(location);
  }

  const [forecast, hourly, current, alertsResult] = await Promise.all([
    fetchForecast(location, fetchImpl),
    fetchHourly(location, fetchImpl).catch(() => [] as HourlyPeriod[]),
    fetchCurrentConditions(location, fetchImpl).catch(() => null),
    fetchAlerts(lat, lon, fetchImpl)
      .then((alerts) => ({ alerts, unavailable: false }))
      .catch(() => ({ alerts: [] as WeatherAlert[], unavailable: true })),
  ]);

  return {
    location,
    forecast,
    hourly,
    current,
    alerts: alertsResult.alerts,
    alertsUnavailable: alertsResult.unavailable,
  };
}
