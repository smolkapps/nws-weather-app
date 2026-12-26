import { SUPPORTED_LOCALES, type LocaleCode } from '../i18n/locales';
import { useI18n } from '../i18n/I18nContext';
import { ShareButton } from './ShareButton';

interface Props {
  shareQuery?: string | null;
  locationName?: string | null;
  isDemo?: boolean;
}

export function HeaderControls({
  shareQuery = null,
  locationName = null,
  isDemo = false,
}: Props) {
  const { locale, setLocale, units, setUnits, t } = useI18n();

  return (
    <div className="header-controls">
      <div
        className="unit-toggle"
        role="group"
        aria-label={t('unitToggleAria')}
      >
        <button
          type="button"
          className={`unit-btn${units === 'F' ? ' active' : ''}`}
          aria-pressed={units === 'F'}
          onClick={() => setUnits('F')}
        >
          <span dir="ltr">{t('unitImperial')}</span>
        </button>
        <button
          type="button"
          className={`unit-btn${units === 'C' ? ' active' : ''}`}
          aria-pressed={units === 'C'}
          onClick={() => setUnits('C')}
        >
          <span dir="ltr">{t('unitMetric')}</span>
        </button>
      </div>

      <label className="lang-picker">
        <svg
          className="globe-icon"
          viewBox="0 0 24 24"
          width="16"
          height="16"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.9"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="9.5" />
          <path d="M2.6 12h18.8" />
          <path d="M12 2.5c2.7 2.6 4.2 5.9 4.2 9.5s-1.5 6.9-4.2 9.5c-2.7-2.6-4.2-5.9-4.2-9.5S9.3 5.1 12 2.5Z" />
        </svg>
        <span className="sr-only">{t('langSwitcherLabel')}</span>
        <select
          aria-label={t('langSwitcherAria')}
          value={locale}
          onChange={(e) => setLocale(e.target.value as LocaleCode)}
        >
          {SUPPORTED_LOCALES.map((loc) => (
            <option key={loc.code} value={loc.code} lang={loc.code} dir={loc.dir}>
              {loc.nativeName}
            </option>
          ))}
        </select>
      </label>

      <ShareButton
        shareQuery={shareQuery}
        locationName={locationName}
        isDemo={isDemo}
      />
    </div>
  );
}
