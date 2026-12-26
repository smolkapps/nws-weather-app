import { useI18n } from '../i18n/I18nContext';
import { fahrenheitToCelsius } from '../i18n/weatherText';
import { buildTempBuckets, type KalshiTempMarket } from '../lib/kalshi';

interface Props {
  market: KalshiTempMarket;
  /** Today's forecast high in F, if known (used to highlight the bucket). */
  forecastHighF: number | null;
}

export function KalshiTempCard({ market, forecastHighF }: Props) {
  const { units, t } = useI18n();
  const buckets =
    forecastHighF !== null ? buildTempBuckets(forecastHighF, 2, 5) : [];

  const formattedHigh =
    forecastHighF !== null
      ? units === 'C'
        ? `${forecastHighF}°F (${fahrenheitToCelsius(forecastHighF)}°C)`
        : `${forecastHighF}°F`
      : '';

  const introParts =
    forecastHighF !== null
      ? t('kalshiBucketIntro', { temp: '__TEMP__' }).split('__TEMP__')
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

      {forecastHighF !== null && buckets.length > 0 && (
        <>
          <p className="lede" style={{ marginBottom: '0.25rem' }}>
            {introParts[0]}
            <strong className="num-ltr tabular-nums" dir="ltr">
              {formattedHigh}
            </strong>
            {introParts[1] ?? ''}
          </p>
          <div className="bucket-ladder">
            {buckets.map((b) => (
              <span
                className={`bucket tabular-nums${b.containsForecast ? ' hit' : ''}`}
                key={b.label}
                dir="ltr"
              >
                {b.label}
              </span>
            ))}
          </div>
        </>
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
