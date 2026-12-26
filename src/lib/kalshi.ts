// Kalshi temperature-market reference logic.
//
// Kalshi (kalshi.com) lists daily "highest temperature" event contracts for
// several U.S. cities. For the seven cities linked below, Kalshi's contract
// rules settle on The Weather Company's daily high temperature report
// (weather.com/kalshi) for the station code listed in each series.
//
// IMPORTANT: We do NOT fetch live Kalshi prices, quote odds, or guess active
// strike ranges (Kalshi contract brackets vary by day and may start on odd or
// even integers). We link to the series page for comparison alongside the NWS
// forecast high. No financial advice and no affiliation with Kalshi.

export interface KalshiTempMarket {
  /** Kalshi series ticker for the daily-high market, e.g. "KXHIGHNY". */
  seriesTicker: string;
  /** Human label for the city the market settles on. */
  city: string;
  state: string;
  /** Settlement station listed on Kalshi's weather.com/kalshi source. */
  settlementStation: string;
  /** Canonical URL to the market series on Kalshi. */
  url: string;
}

// Series tickers follow Kalshi's "highest temperature in <city>" markets for
// seven supported U.S. cities. We link to the series page so links stay valid
// day to day.
const MARKETS: KalshiTempMarket[] = [
  {
    seriesTicker: 'KXHIGHNY',
    city: 'New York',
    state: 'NY',
    settlementStation: 'Central Park (CLINYC)',
    url: 'https://kalshi.com/markets/kxhighny/highest-temperature-in-nyc',
  },
  {
    seriesTicker: 'KXHIGHCHI',
    city: 'Chicago',
    state: 'IL',
    settlementStation: 'Chicago Midway (CLIMDW)',
    url: 'https://kalshi.com/markets/kxhighchi/highest-temperature-in-chicago',
  },
  {
    seriesTicker: 'KXHIGHMIA',
    city: 'Miami',
    state: 'FL',
    settlementStation: 'Miami Intl (CLIMIA)',
    url: 'https://kalshi.com/markets/kxhighmia/highest-temperature-in-miami',
  },
  {
    seriesTicker: 'KXHIGHAUS',
    city: 'Austin',
    state: 'TX',
    settlementStation: 'Austin-Bergstrom (CLIAUS)',
    url: 'https://kalshi.com/markets/kxhighaus/highest-temperature-in-austin',
  },
  {
    seriesTicker: 'KXHIGHDEN',
    city: 'Denver',
    state: 'CO',
    settlementStation: 'Denver Intl (CLIDEN)',
    url: 'https://kalshi.com/markets/kxhighden/highest-temperature-in-denver',
  },
  {
    seriesTicker: 'KXHIGHLAX',
    city: 'Los Angeles',
    state: 'CA',
    settlementStation: 'LAX (CLILAX)',
    url: 'https://kalshi.com/markets/kxhighlax/highest-temperature-in-los-angeles',
  },
  {
    seriesTicker: 'KXHIGHPHIL',
    city: 'Philadelphia',
    state: 'PA',
    settlementStation: 'Philadelphia Intl (CLIPHL)',
    url: 'https://kalshi.com/markets/kxhighphil/highest-temperature-in-philadelphia',
  },
];

function norm(s: string): string {
  return s.trim().toLowerCase();
}

/**
 * Find the Kalshi daily-high temperature market linked for a given city/state,
 * if one is configured. Matching is case-insensitive on the city name and, when
 * a state is provided, must also match the state to avoid false positives.
 */
export function findKalshiTempMarket(
  city: string | null | undefined,
  state?: string | null | undefined,
): KalshiTempMarket | null {
  if (!city) return null;
  const c = norm(city);
  const s = state ? norm(state) : null;

  for (const m of MARKETS) {
    if (norm(m.city) !== c) continue;
    if (s && norm(m.state) !== s) continue;
    return m;
  }
  return null;
}

/** All cities linked to Kalshi temperature markets in PlainWeather. */
export function allKalshiTempMarkets(): readonly KalshiTempMarket[] {
  return MARKETS;
}

export interface TempBucket {
  low: number;
  high: number;
  label: string;
  /** True if the provided forecast high falls within this bucket. */
  containsForecast: boolean;
}

/**
 * Pure bucket-ladder helper kept for reference/tests. Not displayed in the
 * live Kalshi card because Kalshi's live strike boundaries vary by day.
 */
export function buildTempBuckets(
  forecastHighF: number,
  width = 2,
  count = 5,
): TempBucket[] {
  if (!Number.isFinite(forecastHighF) || width <= 0 || count <= 0) return [];
  const base = Math.floor(forecastHighF / width) * width;
  const half = Math.floor(count / 2);
  const start = base - half * width;

  const buckets: TempBucket[] = [];
  for (let i = 0; i < count; i++) {
    const low = start + i * width;
    const high = low + width - 1;
    const label =
      low < 0 || high < 0 ? `${low} to ${high}°F` : `${low}-${high}°F`;
    buckets.push({
      low,
      high,
      label,
      containsForecast: forecastHighF >= low && forecastHighF <= high,
    });
  }
  return buckets;
}
