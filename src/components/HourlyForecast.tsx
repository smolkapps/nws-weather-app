import { useState } from 'react';
import { useI18n } from '../i18n/I18nContext';
import {
  formatDisplayTemp,
  formatLocalizedHour,
  localizeWeatherPhrase,
} from '../i18n/weatherText';
import type { HourlyPeriod } from '../lib/types';

interface Props {
  periods: HourlyPeriod[];
  /** IANA time zone of the location, so hours render in local wall-clock. */
  timeZone?: string;
  /** How many upcoming hours to show. */
  hours?: number;
}

export function HourlyForecast({ periods, timeZone, hours = 12 }: Props) {
  const { locale, localeInfo, units, t } = useI18n();
  const [open, setOpen] = useState(false);

  if (periods.length === 0) return null;

  const upcoming = periods.slice(0, hours);

  return (
    <section className="card" aria-label={t('hourlyRegionAria')}>
      <h2 className="hourly-heading section-title">
        <button
          type="button"
          className="hourly-toggle"
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
        >
          <span>{t('hourlyTitle')}</span>
          <svg
            className={`hourly-chevron${open ? ' open' : ''}`}
            viewBox="0 0 24 24"
            width="16"
            height="16"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="m6 9 6 6 6-6" />
          </svg>
        </button>
      </h2>

      {open && (
        <div className="hourly-strip" role="list">
          {upcoming.map((h) => (
            <div className="hour" role="listitem" key={h.number}>
              <div className="hour-time tabular-nums" dir="ltr">
                {formatLocalizedHour(h.startTime, localeInfo.intlLocale, timeZone)}
              </div>
              {h.icon && (
                <img
                  className="hour-icon"
                  src={h.icon}
                  alt=""
                  aria-hidden="true"
                  onError={(e) => {
                    e.currentTarget.style.display = 'none';
                  }}
                />
              )}
              <div className="hour-temp tabular-nums" dir="ltr">
                {formatDisplayTemp(h.temperatureF, units)}
              </div>
              {h.precipPercent !== null && h.precipPercent > 0 && (
                <div className="hour-pop tabular-nums" dir="ltr">
                  {h.precipPercent}%
                </div>
              )}
              <div className="hour-desc">
                {localizeWeatherPhrase(h.shortForecast, locale, t)}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
