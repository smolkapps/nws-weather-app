import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { tFor, type TranslationKey } from './catalog';
import {
  detectInitialLocale,
  detectInitialUnits,
  LOCALE_BY_CODE,
  localeBasePath,
  type LocaleCode,
  type LocaleInfo,
  type UnitSystem,
} from './locales';

export interface I18nContextValue {
  locale: LocaleCode;
  localeInfo: LocaleInfo;
  units: UnitSystem;
  setLocale: (next: LocaleCode) => void;
  setUnits: (next: UnitSystem) => void;
  t: (key: TranslationKey, vars?: Record<string, string | number>) => string;
}

const DEFAULT_CONTEXT: I18nContextValue = {
  locale: 'en',
  localeInfo: LOCALE_BY_CODE.en,
  units: 'F',
  setLocale: () => {},
  setUnits: () => {},
  t: (key, vars) => tFor('en', key, vars),
};

const I18nContext = createContext<I18nContextValue>(DEFAULT_CONTEXT);

export function I18nProvider({
  initialLocale,
  initialUnits,
  children,
}: {
  initialLocale?: LocaleCode;
  initialUnits?: UnitSystem;
  children: ReactNode;
}) {
  const [locale, setLocaleState] = useState<LocaleCode>(
    () => initialLocale ?? detectInitialLocale(),
  );
  const [units, setUnitsState] = useState<UnitSystem>(
    () => initialUnits ?? detectInitialUnits(initialLocale ?? detectInitialLocale()),
  );
  const [userPinnedUnits, setUserPinnedUnits] = useState<boolean>(() => {
    if (initialUnits) return true;
    if (typeof window === 'undefined') return false;
    try {
      const saved = window.localStorage.getItem('plainweather.units');
      return saved === 'F' || saved === 'C';
    } catch {
      return false;
    }
  });

  const localeInfo = LOCALE_BY_CODE[locale];

  useEffect(() => {
    document.documentElement.lang = locale;
    document.documentElement.dir = localeInfo.dir;
  }, [locale, localeInfo.dir]);

  const setLocale = useCallback(
    (next: LocaleCode) => {
      setLocaleState(next);
      if (!userPinnedUnits) {
        setUnitsState(LOCALE_BY_CODE[next].defaultUnits);
      }
      try {
        window.localStorage.setItem('plainweather.locale', next);
      } catch {
        // Storage optional
      }
      try {
        const search = window.location.search || '';
        const hash = window.location.hash || '';
        const targetPath = `${localeBasePath(next)}${search}${hash}`;
        if (`${window.location.pathname}${search}${hash}` !== targetPath) {
          window.history.pushState(null, '', targetPath);
        }
      } catch {
        // History API restricted
      }
    },
    [userPinnedUnits],
  );

  const setUnits = useCallback((next: UnitSystem) => {
    setUnitsState(next);
    setUserPinnedUnits(true);
    try {
      window.localStorage.setItem('plainweather.units', next);
    } catch {
      // Storage optional
    }
  }, []);

  const t = useCallback(
    (key: TranslationKey, vars?: Record<string, string | number>) =>
      tFor(locale, key, vars),
    [locale],
  );

  const value = useMemo<I18nContextValue>(
    () => ({
      locale,
      localeInfo,
      units,
      setLocale,
      setUnits,
      t,
    }),
    [locale, localeInfo, units, setLocale, setUnits, t],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  return useContext(I18nContext);
}
