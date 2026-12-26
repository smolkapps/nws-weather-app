// Geocoding: turn a user query (city, "City, ST", ZIP code, street address, or
// "lat,lon") into coordinates for the U.S. National Weather Service API.
//
// Resolution order (all keyless and CORS-enabled for browser clients):
//   1. Direct "lat,lon" coordinates (offline, instant)
//   2. Built-in coordinates for default & quick-pick major U.S./PR cities (offline)
//   3. 5-digit U.S. ZIP / ZIP+4 via Zippopotam.us, falling back to Nominatim
//      (covers territories such as Puerto Rico where Zippopotam returns 404)
//   4. Free-form U.S. place/city/address search via OpenStreetMap Nominatim

export interface GeocodeResult {
  lat: number;
  lon: number;
  label: string;
}

export class GeocodeServiceError extends Error {
  readonly status?: number;

  constructor(message: string, status?: number) {
    super(message);
    this.name = 'GeocodeServiceError';
    this.status = status;
  }
}

const LATLON_RE =
  /^\s*(-?\d{1,3}(?:\.\d+)?)\s*,\s*(-?\d{1,3}(?:\.\d+)?)\s*$/;

const ZIP_RE = /^\s*(\d{5})(?:-\d{4})?\s*$/;

const US_COUNTRY_CODES = 'us,pr,vi,gu,as,mp';
const NOMINATIM_SEARCH = 'https://nominatim.openstreetmap.org/search';
const ZIPPOPOTAM_US = 'https://api.zippopotam.us/us';
const GEOCODE_TIMEOUT_MS = 8000;

const MAX_CACHE_ENTRIES = 100;
const geocodeCache = new Map<string, GeocodeResult | null>();

function normalizeKey(query: string): string {
  return query.trim().toLowerCase().replace(/\s+/g, ' ');
}

function buildRequestInit(): RequestInit {
  const init: RequestInit = {
    headers: { Accept: 'application/json' },
  };
  if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function') {
    init.signal = AbortSignal.timeout(GEOCODE_TIMEOUT_MS);
  }
  return init;
}

// Instant lookup for the default city, quick-pick chips, and Kalshi reference
// cities so initial page load and preset clicks need zero geocoder round trips.
const BUILTIN_PLACES: Record<string, GeocodeResult> = (() => {
  const entries: Array<[string[], GeocodeResult]> = [
    [
      ['new york, ny', 'new york', 'nyc', 'new york city', 'new york city, ny'],
      { lat: 40.7128, lon: -74.006, label: 'New York, NY' },
    ],
    [
      ['chicago, il', 'chicago'],
      { lat: 41.8781, lon: -87.6298, label: 'Chicago, IL' },
    ],
    [
      ['denver, co', 'denver'],
      { lat: 39.7392, lon: -104.9903, label: 'Denver, CO' },
    ],
    [
      ['austin, tx', 'austin'],
      { lat: 30.2672, lon: -97.7431, label: 'Austin, TX' },
    ],
    [
      ['miami, fl', 'miami'],
      { lat: 25.7617, lon: -80.1918, label: 'Miami, FL' },
    ],
    [
      ['los angeles, ca', 'los angeles', 'la, ca'],
      { lat: 34.0522, lon: -118.2437, label: 'Los Angeles, CA' },
    ],
    [
      ['philadelphia, pa', 'philadelphia', 'philly'],
      { lat: 39.9526, lon: -75.1652, label: 'Philadelphia, PA' },
    ],
    [
      ['san juan, pr', 'san juan', 'san juan, puerto rico'],
      { lat: 18.4655, lon: -66.1057, label: 'San Juan, PR' },
    ],
    [
      ['saipan', 'saipan, mp', 'saipan, northern mariana islands'],
      { lat: 15.1833, lon: 145.75, label: 'Saipan, MP' },
    ],
    [
      ['hagatna, gu', 'hagåtña, gu', 'hagatna, guam', 'hagåtña, guam', 'guam'],
      { lat: 13.4757, lon: 144.7489, label: 'Hagåtña, GU' },
    ],
    [
      ['charlotte amalie, vi', 'st. thomas, vi', 'st thomas, vi'],
      { lat: 18.3419, lon: -64.9307, label: 'Charlotte Amalie, VI' },
    ],
  ];
  const map: Record<string, GeocodeResult> = {};
  for (const [aliases, place] of entries) {
    for (const alias of aliases) {
      map[alias] = place;
    }
  }
  return map;
})();

/**
 * If the query is a bare "lat,lon" pair, parse it without any network call.
 * Returns null if the string is not a coordinate pair or is out of range.
 */
export function parseLatLon(query: string): GeocodeResult | null {
  const m = LATLON_RE.exec(query);
  if (!m) return null;
  const lat = Number(m[1]);
  const lon = Number(m[2]);
  if (lat < -90 || lat > 90 || lon < -180 || lon > 180) return null;
  return { lat, lon, label: `${lat}, ${lon}` };
}

/** Extract a 5-digit U.S. ZIP code (accepts 5-digit or ZIP+4), or null. */
export function parseZipCode(query: string): string | null {
  const m = ZIP_RE.exec(query);
  return m ? m[1] : null;
}

/** Look up a built-in major U.S./territory city without a network call. */
export function lookupBuiltinPlace(query: string): GeocodeResult | null {
  const hit = BUILTIN_PLACES[normalizeKey(query)];
  return hit ? { ...hit } : null;
}

export function clearGeocodeCache(): void {
  geocodeCache.clear();
}

export function buildZippopotamUrl(zip5: string): string {
  return `${ZIPPOPOTAM_US}/${encodeURIComponent(zip5)}`;
}

interface ZippopotamResponse {
  'post code'?: string;
  places?: Array<{
    'place name'?: string;
    'state abbreviation'?: string;
    latitude?: string;
    longitude?: string;
  }>;
}

export function parseZippopotamResponse(
  data: ZippopotamResponse,
): GeocodeResult | null {
  const place = data.places?.[0];
  if (!place?.latitude?.trim() || !place?.longitude?.trim()) return null;
  const lat = Number(place.latitude);
  const lon = Number(place.longitude);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  const city = place['place name'] ?? '';
  const state = place['state abbreviation'] ?? '';
  const label = city && state ? `${city}, ${state}` : city || data['post code'] || '';
  return { lat, lon, label };
}

export function buildNominatimUrl(
  query: string,
  opts?: { postalCode?: string },
): string {
  const params = new URLSearchParams({
    format: 'jsonv2',
    limit: '5',
    countrycodes: US_COUNTRY_CODES,
    addressdetails: '1',
  });
  if (opts?.postalCode) {
    params.set('postalcode', opts.postalCode);
  } else {
    params.set('q', query);
    // Restrict non-address place searches (no digits) to settlements so
    // foreign cities like "Toronto, Canada" or "Tokyo, Japan" do not match
    // unrelated U.S. streets, stores, or venues.
    if (!/\d/.test(query)) {
      params.set('featureType', 'settlement');
    }
  }
  return `${NOMINATIM_SEARCH}?${params.toString()}`;
}

interface NominatimPlace {
  lat?: string;
  lon?: string;
  name?: string;
  addresstype?: string;
  display_name?: string;
}

const SUB_LOCALITY_ADDRESSTYPES = new Set([
  'quarter',
  'neighbourhood',
  'neighborhood',
  'city_block',
  'hamlet',
]);

export function parseNominatimResponse(
  data: NominatimPlace[],
  query?: string,
): GeocodeResult | null {
  if (!Array.isArray(data)) return null;
  const normalizedQuery = query ? normalizeKey(query) : '';
  const isBarePlaceQuery =
    normalizedQuery.length > 0 &&
    !normalizedQuery.includes(',') &&
    !/\d/.test(normalizedQuery);

  for (const item of data) {
    if (
      typeof item.lat !== 'string' ||
      !item.lat.trim() ||
      typeof item.lon !== 'string' ||
      !item.lon.trim()
    ) {
      continue;
    }
    // Reject loose sub-locality partial matches for bare single-name queries
    // (e.g. bare "Tokyo" matching "Little Tokyo" in Los Angeles).
    if (
      isBarePlaceQuery &&
      item.addresstype &&
      SUB_LOCALITY_ADDRESSTYPES.has(item.addresstype.toLowerCase()) &&
      typeof item.name === 'string' &&
      normalizeKey(item.name) !== normalizedQuery
    ) {
      continue;
    }
    const lat = Number(item.lat);
    const lon = Number(item.lon);
    if (Number.isFinite(lat) && Number.isFinite(lon)) {
      return {
        lat,
        lon,
        label: item.display_name ?? `${lat}, ${lon}`,
      };
    }
  }
  return null;
}

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

async function queryNominatim(
  query: string,
  fetchImpl: FetchLike,
  opts?: { postalCode?: string },
): Promise<GeocodeResult | null> {
  const url = buildNominatimUrl(query, opts);
  const res = await fetchImpl(url, buildRequestInit());
  if (!res.ok) {
    throw new GeocodeServiceError(
      `Geocoder error: ${res.status} ${res.statusText}`,
      res.status,
    );
  }
  const data = (await res.json()) as NominatimPlace[];
  return parseNominatimResponse(data, opts?.postalCode ? undefined : query);
}

function cacheSet(key: string, value: GeocodeResult | null): void {
  if (geocodeCache.size >= MAX_CACHE_ENTRIES) {
    const oldest = geocodeCache.keys().next().value;
    if (oldest !== undefined) geocodeCache.delete(oldest);
  }
  geocodeCache.set(key, value);
}

/**
 * Geocode a U.S. location query. Resolves direct coordinates and preset cities
 * offline, then uses Zippopotam.us (for 5-digit ZIP codes) and OpenStreetMap
 * Nominatim (CORS-enabled). `fetchImpl` is injectable for testing.
 */
export async function geocode(
  query: string,
  fetchImpl?: FetchLike,
): Promise<GeocodeResult | null> {
  const trimmed = query.trim();
  if (!trimmed) return null;

  const direct = parseLatLon(trimmed);
  if (direct) return direct;

  const builtin = lookupBuiltinPlace(trimmed);
  if (builtin) return builtin;

  const useCache = fetchImpl === undefined;
  const activeFetch: FetchLike = fetchImpl ?? fetch;
  const cacheKey = normalizeKey(trimmed);

  if (useCache && geocodeCache.has(cacheKey)) {
    const cached = geocodeCache.get(cacheKey);
    return cached ? { ...cached } : null;
  }

  let result: GeocodeResult | null = null;
  const zip5 = parseZipCode(trimmed);

  if (zip5) {
    let zippoError: unknown = null;
    try {
      const res = await activeFetch(buildZippopotamUrl(zip5), buildRequestInit());
      if (res.ok) {
        const data = (await res.json()) as ZippopotamResponse;
        result = parseZippopotamResponse(data);
      } else if (res.status !== 404) {
        zippoError = new GeocodeServiceError(
          `ZIP lookup error: ${res.status} ${res.statusText}`,
          res.status,
        );
      }
    } catch (err) {
      zippoError = err;
    }

    if (!result) {
      try {
        result = await queryNominatim(zip5, activeFetch, { postalCode: zip5 });
      } catch (nomErr) {
        throw nomErr ?? zippoError;
      }
      // If Zippopotam failed (outage/timeout) and Nominatim had no postal match,
      // surface the upstream error rather than misreporting a valid ZIP as missing.
      if (!result && zippoError) {
        throw zippoError;
      }
    }
  } else {
    result = await queryNominatim(trimmed, activeFetch);
  }

  if (useCache && result) {
    cacheSet(cacheKey, result);
  }
  return result ? { ...result } : null;
}
