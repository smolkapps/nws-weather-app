import { useI18n } from '../i18n/I18nContext';
import { fahrenheitToCelsius, localizePeriodName } from '../i18n/weatherText';
import type { NextForecastHigh } from '../lib/forecast';
import type { KalshiTempMarket } from '../lib/kalshi';

interface Props {
  market: KalshiTempMarket;
  /** Next daytime NWS forecast high + period label, if known. */
  forecastHigh: NextForecastHigh | null;
  timeZone?: string;
}

export function KalshiTempCard({ market, forecastHigh, timeZone }: Props) {
  const { locale, units, t } = useI18n();

  const formattedHigh =
    forecastHigh !== null
      ? units === 'C'
        ? `${forecastHigh.temperatureF}°F (${fahrenheitToCelsius(forecastHigh.temperatureF)}°C)`
        : `${forecastHigh.temperatureF}°F`
      : '';

  const localizedPeriod =
    forecastHigh !== null
      ? localizePeriodName(forecastHigh.periodName, locale, t, {
          startTime: forecastHigh.startTime,
          isDaytime: forecastHigh.isDaytime,
          timeZone,
        })
      : '';

  const comparisonParts =
    forecastHigh !== null
      ? t('kalshiHighComparison', {
          period: localizedPeriod,
          temp: '__TEMP__',
        }).split('__TEMP__')
      : [];

  return (
    <section className="card kalshi-card" aria-label={t('kalshiRegionAria')}>
      <h3>{t('kalshiHeading', { city: market.city })}</h3>
      <p className="lede">
        {t('kalshiLede', {
          city: market.city,
          ticker: market.seriesTicker,
          station: market.settlementStation,
        })}
      </p>

      {forecastHigh !== null && (
        <p className="lede">
          {comparisonParts[0]}
          <strong className="kalshi-temp num-ltr tabular-nums" dir="ltr">
            {formattedHigh}
          </strong>
          {comparisonParts[1] ?? ''}
        </p>
      )}

      <a
        className="kalshi-link"
        href={market.url}
        target="_blank"
        rel="noopener noreferrer"
      >
        <span>{t('kalshiCta', { city: market.city })}</span>{' '}
        <span className="ix" aria-hidden="true">
          →
        </span>
      </a>

      <p className="disclaimer">{t('kalshiDisclaimer')}</p>
    </section>
  );
}
