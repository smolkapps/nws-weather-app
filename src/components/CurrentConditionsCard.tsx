import { useI18n } from '../i18n/I18nContext';
import {
  formatDisplayTemp,
  formatDisplayWind,
  formatLocalizedDateTime,
  localizeWeatherPhrase,
} from '../i18n/weatherText';
import type { CurrentConditions, Location } from '../lib/types';
import { formatPercent } from '../lib/units';

interface Props {
  location: Location;
  current: CurrentConditions | null;
}

export function CurrentConditionsCard({ location, current }: Props) {
  const { locale, localeInfo, units, t } = useI18n();
  const gridToken = '__GRID_TOKEN__';
  const officeLineParts = t('nwsOfficeGrid', {
    office: location.gridId,
    grid: gridToken,
  }).split(gridToken);

  const apparentF = current ? (current.heatIndexF ?? current.windChillF) : null;

  return (
    <section className="card" aria-label={t('currentRegionAria')}>
      <h2 className="location-title">
        <span dir="ltr">
          {location.city}
          {location.state ? `, ${location.state}` : ''}
        </span>
      </h2>
      <p className="location-sub">
        {officeLineParts[0]}
        <span className="num-ltr tabular-nums" dir="ltr">
          {location.gridX},{location.gridY}
        </span>
        {officeLineParts[1] ?? ''}
      </p>

      {current ? (
        <>
          <div className="current-grid" style={{ marginTop: '0.75rem' }}>
            <div className="current-temp tabular-nums" dir="ltr">
              {formatDisplayTemp(current.temperatureF, units)}
            </div>
            <div>
              {(() => {
                const desc = localizeWeatherPhrase(
                  current.description,
                  locale,
                  t,
                ).trim();
                return desc ? <div className="current-desc">{desc}</div> : null;
              })()}
              <div className="location-sub">
                <span dir="ltr">
                  {current.stationName} ({current.stationId})
                </span>{' '}
                ·{' '}
                <span className="num-ltr tabular-nums" dir="ltr">
                  {formatLocalizedDateTime(
                    current.timestamp,
                    localeInfo.intlLocale,
                    location.timeZone,
                  ) ?? current.timestamp}
                </span>
              </div>
            </div>
          </div>

          <div className="metrics">
            <div className="metric">
              <span className="label">{t('humidity')}</span>
              <span className="value tabular-nums" dir="ltr">
                {formatPercent(current.humidityPercent)}
              </span>
            </div>
            <div className="metric">
              <span className="label">{t('dewPoint')}</span>
              <span className="value tabular-nums" dir="ltr">
                {formatDisplayTemp(current.dewpointF, units)}
              </span>
            </div>
            <div className="metric">
              <span className="label">{t('wind')}</span>
              <span className="value tabular-nums" dir="ltr">
                {formatDisplayWind(current.windSpeedMph, current.windCardinal, units)}
              </span>
            </div>
            {apparentF !== null && (
              <div className="metric">
                <span className="label">{t('feelsLike')}</span>
                <span className="value tabular-nums" dir="ltr">
                  {formatDisplayTemp(apparentF, units)}
                </span>
              </div>
            )}
          </div>
        </>
      ) : (
        <p className="status">{t('currentUnavailable')}</p>
      )}
    </section>
  );
}
