import type { TranslationKey } from './catalog';
import type { LocaleCode, UnitSystem } from './locales';

/** Fahrenheit -> Celsius rounded to nearest integer. Null-safe. */
export function fahrenheitToCelsius(f: number | null | undefined): number | null {
  if (f === null || f === undefined || Number.isNaN(f)) return null;
  return Math.round(((f - 32) * 5) / 9);
}

/** Miles/hour -> kilometers/hour rounded to nearest integer. Null-safe. */
export function mphToKmh(mph: number | null | undefined): number | null {
  if (mph === null || mph === undefined || Number.isNaN(mph)) return null;
  return Math.round(mph * 1.609344);
}

/** Format temperature in selected unit system ("80°F" or "27°C", "--" on null). */
export function formatDisplayTemp(
  tempF: number | null | undefined,
  units: UnitSystem,
): string {
  if (tempF === null || tempF === undefined || Number.isNaN(tempF)) return '--';
  if (units === 'C') {
    const c = fahrenheitToCelsius(tempF);
    return c === null ? '--' : `${c}°C`;
  }
  return `${Math.round(tempF)}°F`;
}

/** Format wind speed + optional cardinal bearing ("8 mph WSW" or "13 km/h WSW"). */
export function formatDisplayWind(
  speedMph: number | null | undefined,
  cardinal: string | null | undefined,
  units: UnitSystem,
): string {
  if (speedMph === null || speedMph === undefined || Number.isNaN(speedMph)) {
    return '--';
  }
  const dirSuffix = cardinal ? ` ${cardinal}` : '';
  if (units === 'C') {
    const kmh = mphToKmh(speedMph);
    return kmh === null ? '--' : `${kmh} km/h${dirSuffix}`;
  }
  return `${Math.round(speedMph)} mph${dirSuffix}`;
}

/**
 * Convert NWS textual wind strings such as "7 mph" or "6 to 12 mph" into metric
 * "11 km/h" or "10–19 km/h" when units === 'C'. Preserves original string for 'F'.
 */
export function convertNwsWindString(raw: string, units: UnitSystem): string {
  if (!raw || units === 'F') return raw;
  const rangeMatch = /^\s*(\d+)\s+to\s+(\d+)\s*mph\s*$/i.exec(raw);
  if (rangeMatch) {
    const lo = Math.round(Number(rangeMatch[1]) * 1.609344);
    const hi = Math.round(Number(rangeMatch[2]) * 1.609344);
    return `${lo}–${hi} km/h`;
  }
  const singleMatch = /^\s*(\d+)\s*mph\s*$/i.exec(raw);
  if (singleMatch) {
    const v = Math.round(Number(singleMatch[1]) * 1.609344);
    return `${v} km/h`;
  }
  return raw;
}

const PERIOD_MAP: Record<string, TranslationKey> = {
  Today: 'periodToday',
  Tonight: 'periodTonight',
  'This Morning': 'periodThisMorning',
  'This Afternoon': 'periodThisAfternoon',
  Overnight: 'periodOvernight',
  Monday: 'periodMonday',
  'Monday Night': 'periodMondayNight',
  Tuesday: 'periodTuesday',
  'Tuesday Night': 'periodTuesdayNight',
  Wednesday: 'periodWednesday',
  'Wednesday Night': 'periodWednesdayNight',
  Thursday: 'periodThursday',
  'Thursday Night': 'periodThursdayNight',
  Friday: 'periodFriday',
  'Friday Night': 'periodFridayNight',
  Saturday: 'periodSaturday',
  'Saturday Night': 'periodSaturdayNight',
  Sunday: 'periodSunday',
  'Sunday Night': 'periodSundayNight',
};

const PHRASE_MAP: Record<string, TranslationKey> = {
  sunny: 'wxSunny',
  'mostly sunny': 'wxMostlySunny',
  'partly sunny': 'wxPartlySunny',
  clear: 'wxClear',
  'mostly clear': 'wxMostlyClear',
  'partly cloudy': 'wxPartlyCloudy',
  'mostly cloudy': 'wxMostlyCloudy',
  cloudy: 'wxCloudy',
  'patchy fog': 'wxPatchyFog',
  fog: 'wxFog',
  rain: 'wxRain',
  'rain showers': 'wxRainShowers',
  'chance rain showers': 'wxChanceRainShowers',
  'slight chance rain showers': 'wxSlightChanceRainShowers',
  'showers and thunderstorms': 'wxShowersAndThunderstorms',
  'chance showers and thunderstorms': 'wxChanceShowersAndThunderstorms',
  'slight chance showers and thunderstorms': 'wxSlightChanceShowersAndThunderstorms',
  thunderstorms: 'wxThunderstorms',
  snow: 'wxSnow',
  'chance snow': 'wxChanceSnow',
  windy: 'wxWindy',
  breezy: 'wxBreezy',
};

type Translator = (key: TranslationKey, vars?: Record<string, string | number>) => string;

export function localizePeriodName(
  name: string,
  locale: LocaleCode,
  t: Translator,
  opts?: { startTime?: string; isDaytime?: boolean; timeZone?: string },
): string {
  if (locale === 'en' || !name) return name;
  const trimmed = name.trim();
  const key = PERIOD_MAP[trimmed];
  if (key) return t(key);

  // Holiday period labels (e.g. "New Year's Day", "New Year's Night",
  // "Christmas Day", "Independence Day") are not in the fixed weekday map.
  // Fall back to the localized weekday/night derived from startTime.
  if (opts?.startTime) {
    const ts = Date.parse(opts.startTime);
    if (!Number.isNaN(ts)) {
      try {
        const weekday = new Intl.DateTimeFormat('en-US', {
          weekday: 'long',
          timeZone: opts.timeZone || undefined,
        }).format(new Date(ts));
        const isNight =
          opts.isDaytime === false || /\bnight\b/i.test(trimmed);
        const fallbackKey = PERIOD_MAP[isNight ? `${weekday} Night` : weekday];
        if (fallbackKey) return t(fallbackKey);
      } catch {
        // Fall through to raw name if timeZone is invalid.
      }
    }
  }
  return name;
}

export function localizeWeatherPhrase(phrase: string, locale: LocaleCode, t: Translator): string {
  if (locale === 'en' || !phrase) return phrase;
  const trimmed = phrase.trim();
  const thenParts = trimmed.split(/\s+then\s+/i);
  if (thenParts.length === 2) {
    const first = localizeWeatherPhrase(thenParts[0], locale, t);
    const second = localizeWeatherPhrase(thenParts[1], locale, t);
    return t('wxThen', { first, second });
  }
  const key = PHRASE_MAP[trimmed.toLowerCase()];
  return key ? t(key) : phrase;
}

export function localizeTrend(trend: string | null, locale: LocaleCode, t: Translator): string | null {
  if (!trend || locale === 'en') return trend;
  const lower = trend.trim().toLowerCase();
  if (lower === 'rising') return t('trendRising');
  if (lower === 'falling') return t('trendFalling');
  return trend;
}

export function formatLocalizedHour(iso: string, intlLocale: string, timeZone?: string): string {
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return iso;
  try {
    return new Intl.DateTimeFormat(intlLocale, {
      hour: 'numeric',
      ...(intlLocale === 'en-US' ? { hour12: true } : {}),
      timeZone: timeZone || undefined,
    }).format(new Date(t));
  } catch {
    return iso;
  }
}

export function formatLocalizedDateTime(
  iso: string | null,
  intlLocale: string,
  timeZone?: string,
  includeMonthDay = false,
): string | null {
  if (!iso) return null;
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return null;
  try {
    return new Intl.DateTimeFormat(intlLocale, {
      timeZone: timeZone || undefined,
      weekday: 'short',
      ...(includeMonthDay ? { month: 'short', day: 'numeric' } : {}),
      hour: 'numeric',
      minute: '2-digit',
    }).format(new Date(t));
  } catch {
    return iso;
  }
}
