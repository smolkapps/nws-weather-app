import type { TranslationKey } from '../i18n/catalog';
import { useI18n } from '../i18n/I18nContext';
import { formatLocalizedDateTime } from '../i18n/weatherText';
import type { AlertSeverity, WeatherAlert } from '../lib/types';

interface Props {
  alerts: WeatherAlert[];
  /** IANA time zone of the location, for onset/end/expiry times. */
  timeZone?: string;
  /** True when the alerts endpoint failed so we warn instead of showing silence. */
  unavailable?: boolean;
}

const SEVERITY_LABEL_KEY: Record<AlertSeverity, TranslationKey> = {
  Extreme: 'sevExtreme',
  Severe: 'sevSevere',
  Moderate: 'sevModerate',
  Minor: 'sevMinor',
  Unknown: 'sevUnknown',
};

export function AlertsList({ alerts, timeZone, unavailable = false }: Props) {
  const { locale, localeInfo, t } = useI18n();

  if (alerts.length === 0) {
    if (!unavailable) return null;
    return (
      <section
        className="card alerts-unavailable"
        role="status"
        aria-label={t('alertsRegionAria')}
      >
        <p className="alerts-unavailable-text">{t('alertsUnavailable')}</p>
      </section>
    );
  }

  return (
    <section className="card" aria-label={t('alertsRegionAria')}>
      <h2 className="section-title">
        {t('alertsTitleCount', { count: alerts.length })}
      </h2>
      {alerts.map((a) => {
        const until = formatLocalizedDateTime(
          a.ends ?? a.expires,
          localeInfo.intlLocale,
          timeZone,
          true,
        );
        const untilParts = until
          ? t('alertsUntil', { time: '__TIME__' }).split('__TIME__')
          : null;

        return (
          <details className={`alert sev-${a.severity}`} key={a.id}>
            <summary>
              <span className="event">{a.event}</span>
              <span className="badge">{t(SEVERITY_LABEL_KEY[a.severity])}</span>
              {until && untilParts && (
                <span className="alert-until">
                  {untilParts[0]}
                  <span className="num-ltr tabular-nums" dir="ltr">
                    {until}
                  </span>
                  {untilParts[1] ?? ''}
                </span>
              )}
            </summary>
            <div className="alert-body">
              {a.headline && a.headline !== a.event && (
                <p className="alert-headline">{a.headline}</p>
              )}
              {a.areaDesc && (
                <p className="area">{t('alertsAreas', { areas: a.areaDesc })}</p>
              )}
              {a.description && <p className="alert-desc">{a.description}</p>}
              {a.instruction && (
                <p className="alert-instruction">
                  <strong>{t('alertsWhatToDo')}</strong> {a.instruction}
                </p>
              )}
            </div>
          </details>
        );
      })}
      <p className="alerts-hint">{t('alertsHint')}</p>
      {locale !== 'en' && (
        <p className="alerts-hint">{t('alertsOfficialNote')}</p>
      )}
    </section>
  );
}
