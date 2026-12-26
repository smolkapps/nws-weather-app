import type { ForecastPeriod } from './types';

export interface NextForecastHigh {
  temperatureF: number;
  periodName: string;
  startTime?: string;
  isDaytime?: boolean;
}

/**
 * Return the next daytime forecast high together with its NWS period name
 * (e.g. "Today", "This Afternoon", or "Saturday" after nightfall). Falls back
 * to the first period if no daytime period exists, or null when empty.
 */
export function nextForecastHigh(
  periods: ForecastPeriod[],
): NextForecastHigh | null {
  const daytime = periods.find((p) => p.isDaytime);
  if (daytime) {
    return {
      temperatureF: daytime.temperatureF,
      periodName: daytime.name,
      startTime: daytime.startTime,
      isDaytime: daytime.isDaytime,
    };
  }
  if (periods.length > 0) {
    return {
      temperatureF: periods[0].temperatureF,
      periodName: periods[0].name,
      startTime: periods[0].startTime,
      isDaytime: periods[0].isDaytime,
    };
  }
  return null;
}

/** Temperature-only helper kept for backwards compatibility. */
export function todaysHighF(periods: ForecastPeriod[]): number | null {
  return nextForecastHigh(periods)?.temperatureF ?? null;
}
