export const POLICY_REVISION = '2026-11-03-v1';
export const SITE_ORIGIN = 'https://nws-weather-app.apps.smolkin.org';

export type UnitSystem = 'F' | 'C';

export type LocaleCode =
  | 'en'
  | 'es'
  | 'es-MX'
  | 'pt-BR'
  | 'fr'
  | 'de'
  | 'it'
  | 'nl'
  | 'ja'
  | 'ko'
  | 'zh-Hans'
  | 'zh-Hant'
  | 'ru'
  | 'uk'
  | 'pl'
  | 'tr'
  | 'ar'
  | 'he'
  | 'hi'
  | 'id'
  | 'vi'
  | 'th'
  | 'my';

export interface LocaleInfo {
  code: LocaleCode;
  nativeName: string;
  englishName: string;
  dir: 'ltr' | 'rtl';
  defaultUnits: UnitSystem;
  ogLocale: string;
  /** BCP-47 tag with Gregorian calendar + Latin digits (0-9) for tabular weather timestamps. */
  intlLocale: string;
  tallScript?: boolean;
}

export const SUPPORTED_LOCALES: readonly LocaleInfo[] = [
  { code: 'en', nativeName: 'English', englishName: 'English (US)', dir: 'ltr', defaultUnits: 'F', ogLocale: 'en_US', intlLocale: 'en-US' },
  { code: 'es', nativeName: 'Español', englishName: 'Spanish', dir: 'ltr', defaultUnits: 'C', ogLocale: 'es_ES', intlLocale: 'es-ES' },
  { code: 'es-MX', nativeName: 'Español (México)', englishName: 'Spanish (Mexico)', dir: 'ltr', defaultUnits: 'C', ogLocale: 'es_MX', intlLocale: 'es-MX' },
  { code: 'pt-BR', nativeName: 'Português (Brasil)', englishName: 'Portuguese (Brazil)', dir: 'ltr', defaultUnits: 'C', ogLocale: 'pt_BR', intlLocale: 'pt-BR' },
  { code: 'fr', nativeName: 'Français', englishName: 'French', dir: 'ltr', defaultUnits: 'C', ogLocale: 'fr_FR', intlLocale: 'fr-FR' },
  { code: 'de', nativeName: 'Deutsch', englishName: 'German', dir: 'ltr', defaultUnits: 'C', ogLocale: 'de_DE', intlLocale: 'de-DE' },
  { code: 'it', nativeName: 'Italiano', englishName: 'Italian', dir: 'ltr', defaultUnits: 'C', ogLocale: 'it_IT', intlLocale: 'it-IT' },
  { code: 'nl', nativeName: 'Nederlands', englishName: 'Dutch', dir: 'ltr', defaultUnits: 'C', ogLocale: 'nl_NL', intlLocale: 'nl-NL' },
  { code: 'ja', nativeName: '日本語', englishName: 'Japanese', dir: 'ltr', defaultUnits: 'C', ogLocale: 'ja_JP', intlLocale: 'ja-JP-u-ca-gregory-nu-latn' },
  { code: 'ko', nativeName: '한국어', englishName: 'Korean', dir: 'ltr', defaultUnits: 'C', ogLocale: 'ko_KR', intlLocale: 'ko-KR' },
  { code: 'zh-Hans', nativeName: '简体中文', englishName: 'Chinese (Simplified)', dir: 'ltr', defaultUnits: 'C', ogLocale: 'zh_CN', intlLocale: 'zh-CN' },
  { code: 'zh-Hant', nativeName: '繁體中文（台灣）', englishName: 'Chinese (Traditional, Taiwan)', dir: 'ltr', defaultUnits: 'C', ogLocale: 'zh_TW', intlLocale: 'zh-TW-u-ca-gregory-nu-latn' },
  { code: 'ru', nativeName: 'Русский', englishName: 'Russian', dir: 'ltr', defaultUnits: 'C', ogLocale: 'ru_RU', intlLocale: 'ru-RU' },
  { code: 'uk', nativeName: 'Українська', englishName: 'Ukrainian', dir: 'ltr', defaultUnits: 'C', ogLocale: 'uk_UA', intlLocale: 'uk-UA' },
  { code: 'pl', nativeName: 'Polski', englishName: 'Polish', dir: 'ltr', defaultUnits: 'C', ogLocale: 'pl_PL', intlLocale: 'pl-PL' },
  { code: 'tr', nativeName: 'Türkçe', englishName: 'Turkish', dir: 'ltr', defaultUnits: 'C', ogLocale: 'tr_TR', intlLocale: 'tr-TR' },
  { code: 'ar', nativeName: 'العربية', englishName: 'Arabic', dir: 'rtl', defaultUnits: 'C', ogLocale: 'ar_SA', intlLocale: 'ar-SA-u-ca-gregory-nu-latn' },
  { code: 'he', nativeName: 'עברית', englishName: 'Hebrew', dir: 'rtl', defaultUnits: 'C', ogLocale: 'he_IL', intlLocale: 'he-IL-u-ca-gregory-nu-latn' },
  { code: 'hi', nativeName: 'हिन्दी', englishName: 'Hindi', dir: 'ltr', defaultUnits: 'C', ogLocale: 'hi_IN', intlLocale: 'hi-IN-u-nu-latn', tallScript: true },
  { code: 'id', nativeName: 'Bahasa Indonesia', englishName: 'Indonesian', dir: 'ltr', defaultUnits: 'C', ogLocale: 'id_ID', intlLocale: 'id-ID' },
  { code: 'vi', nativeName: 'Tiếng Việt', englishName: 'Vietnamese', dir: 'ltr', defaultUnits: 'C', ogLocale: 'vi_VN', intlLocale: 'vi-VN', tallScript: true },
  { code: 'th', nativeName: 'ไทย', englishName: 'Thai', dir: 'ltr', defaultUnits: 'C', ogLocale: 'th_TH', intlLocale: 'th-TH-u-ca-gregory-nu-latn', tallScript: true },
  { code: 'my', nativeName: 'မြန်မာ', englishName: 'Burmese', dir: 'ltr', defaultUnits: 'C', ogLocale: 'my_MM', intlLocale: 'my-MM-u-nu-latn', tallScript: true },
] as const;

export const LOCALE_BY_CODE: Record<LocaleCode, LocaleInfo> = Object.fromEntries(
  SUPPORTED_LOCALES.map((l) => [l.code, l]),
) as Record<LocaleCode, LocaleInfo>;

const LOWER_TO_CANONICAL: Record<string, LocaleCode> = Object.fromEntries(
  SUPPORTED_LOCALES.map((l) => [l.code.toLowerCase(), l.code]),
) as Record<string, LocaleCode>;

/** ASCII-only case fold to avoid Turkish dotted/dotless i traps. */
function asciiLower(s: string): string {
  return s.replace(/[A-Z]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 32));
}

export function normalizeLocale(raw: string | null | undefined): LocaleCode | null {
  if (!raw) return null;
  const cleaned = asciiLower(raw.trim().replace(/_/g, '-'));
  if (LOWER_TO_CANONICAL[cleaned]) return LOWER_TO_CANONICAL[cleaned];
  if (cleaned === 'zh-cn' || cleaned === 'zh-sg' || cleaned === 'zh') return 'zh-Hans';
  if (cleaned === 'zh-tw' || cleaned === 'zh-hk' || cleaned === 'zh-mo') return 'zh-Hant';
  if (cleaned === 'iw' || cleaned.startsWith('iw-')) return 'he';
  if (cleaned === 'in' || cleaned.startsWith('in-')) return 'id';
  const base = cleaned.split('-')[0];
  return LOWER_TO_CANONICAL[base] ?? null;
}

export function parseLocaleFromPathname(pathname: string): LocaleCode | null {
  const seg = pathname.split('/').filter(Boolean)[0];
  if (!seg || seg === 'index.html' || seg === 'privacy.html') return null;
  const exact = LOWER_TO_CANONICAL[asciiLower(seg)];
  return exact ?? null;
}

export function localeBasePath(code: LocaleCode): string {
  return code === 'en' ? '/' : `/${code}/`;
}

export function localePrivacyPath(code: LocaleCode): string {
  return code === 'en' ? '/privacy.html' : `/${code}/privacy.html`;
}

export function detectInitialLocale(): LocaleCode {
  if (typeof window === 'undefined') return 'en';
  const pathLoc = parseLocaleFromPathname(window.location.pathname);
  if (pathLoc) return pathLoc;
  const paramLoc = normalizeLocale(new URLSearchParams(window.location.search).get('lang'));
  if (paramLoc) return paramLoc;
  try {
    const saved = normalizeLocale(window.localStorage.getItem('plainweather.locale'));
    if (saved) return saved;
  } catch {
    // Storage unavailable
  }
  return 'en';
}

export function detectInitialUnits(locale: LocaleCode): UnitSystem {
  if (typeof window !== 'undefined') {
    const u = new URLSearchParams(window.location.search).get('units');
    if (u === 'F' || u === 'C') return u;
    try {
      const saved = window.localStorage.getItem('plainweather.units');
      if (saved === 'F' || saved === 'C') return saved;
    } catch {
      // Storage unavailable
    }
  }
  return LOCALE_BY_CODE[locale].defaultUnits;
}
