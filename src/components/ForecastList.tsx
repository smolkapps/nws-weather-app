import { useI18n } from '../i18n/I18nContext';
import {
  convertNwsWindString,
  formatDisplayTemp,
  localizePeriodName,
  localizeTrend,
  localizeWeatherPhrase,
} from '../i18n/weatherText';
import type { ForecastPeriod } from '../lib/types';

interface Props {
  periods: ForecastPeriod[];
  timeZone?: string;
}

export function ForecastList({ periods, timeZone }: Props) {
  const { locale, units, t } = useI18n();

  if (periods.length === 0) {
    return (
      <section className="card" aria-label={t('forecastRegionAria')}>
        <h2 className="section-title">{t('forecastTitle')}</h2>
        <p className="status">{t('noPeriods')}</p>
      </section>
    );
  }

  return (
    <section className="card" aria-label={t('forecastRegionAria')}>
      <h2 className="section-title">{t('forecastTitle')}</h2>
      <div className="forecast-list">
        {periods.map((p) => {
          const convertedWind = convertNwsWindString(p.windSpeed, units);
          const windValue = p.windDirection
            ? `${p.windDirection} ${convertedWind}`
            : convertedWind;
          const windParts = t('windInline', { wind: '__WIND__' }).split('__WIND__');
          const trend = localizeTrend(p.temperatureTrend, locale, t);

          return (
            <div className="period" key={p.number}>
              <div>
                <div className="name">
                  {localizePeriodName(p.name, locale, t, {
                    startTime: p.startTime,
                    isDaytime: p.isDaytime,
                    timeZone,
                  })}
                </div>
                {p.precipPercent !== null && p.precipPercent > 0 && (
                  <div className="pop tabular-nums">
                    {t('precipProb', { percent: p.precipPercent })}
                  </div>
                )}
              </div>
              <div className="detail">
                {localizeWeatherPhrase(p.shortForecast, locale, t)}
                {p.windSpeed && (
                  <span className="wind">
                    {' '}
                    · {windParts[0]}
                    <span className="num-ltr tabular-nums" dir="ltr">
                      {windValue}
                    </span>
                    {windParts[1] ?? ''}
                  </span>
                )}
              </div>
              <div className="temp tabular-nums">
                <span className="num-ltr" dir="ltr">
                  {formatDisplayTemp(p.temperatureF, units)}
                </span>
                {trend ? <span className="pop"> {trend}</span> : null}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
