import { describe, expect, it } from 'vitest';
import { nextForecastHigh, todaysHighF } from '../forecast';
import { normalizeForecast } from '../normalize';
import type { ForecastPeriod, NwsForecastResponse } from '../types';
import forecastFixture from '../fixtures/forecast.json';

function period(over: Partial<ForecastPeriod>): ForecastPeriod {
  return {
    number: 1,
    name: 'P',
    startTime: '',
    endTime: '',
    isDaytime: true,
    temperatureF: 70,
    temperatureTrend: null,
    precipPercent: null,
    windSpeed: '',
    windDirection: '',
    icon: '',
    shortForecast: '',
    detailedForecast: '',
    ...over,
  };
}

describe('nextForecastHigh / todaysHighF', () => {
  it('returns the first daytime period temperature and name', () => {
    const periods = [
      period({ number: 1, name: 'Tonight', isDaytime: false, temperatureF: 55 }),
      period({ number: 2, name: 'Saturday', isDaytime: true, temperatureF: 88, startTime: '2026-06-27T06:00:00-04:00' }),
    ];
    expect(nextForecastHigh(periods)).toEqual({
      temperatureF: 88,
      periodName: 'Saturday',
      startTime: '2026-06-27T06:00:00-04:00',
      isDaytime: true,
    });
    expect(todaysHighF(periods)).toBe(88);
  });

  it('falls back to the first period when no daytime period exists', () => {
    const periods = [
      period({ number: 1, name: 'Tonight', isDaytime: false, temperatureF: 50 }),
      period({ number: 2, name: 'Overnight', isDaytime: false, temperatureF: 48 }),
    ];
    expect(nextForecastHigh(periods)).toEqual({
      temperatureF: 50,
      periodName: 'Tonight',
      startTime: '',
      isDaytime: false,
    });
    expect(todaysHighF(periods)).toBe(50);
  });

  it('returns null for no periods', () => {
    expect(nextForecastHigh([])).toBeNull();
    expect(todaysHighF([])).toBeNull();
  });

  it('works on the real fixture (first period is daytime, 79F)', () => {
    const periods = normalizeForecast(
      forecastFixture as unknown as NwsForecastResponse,
    );
    expect(nextForecastHigh(periods)).toEqual({
      temperatureF: 79,
      periodName: 'This Afternoon',
      startTime: '2026-06-21T14:00:00-04:00',
      isDaytime: true,
    });
    expect(todaysHighF(periods)).toBe(79);
  });
});
