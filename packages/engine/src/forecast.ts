/**
 * Utilization forecast: mean daily hours over the aircraft's last 30 days (asOf inclusive).
 * An aircraft with no flight logs at all falls back to 0.5 h/day and says so.
 */
import { addDays } from './dates';
import { aircraftHours } from './hours';
import type { FleetState } from './model';

export const UTILIZATION_WINDOW_DAYS = 30;
export const FALLBACK_HOURS_PER_DAY = 0.5;

export type Utilization = { hoursPerDay: number; isFallback: boolean };

export function utilization(fleet: FleetState, aircraftId: string, asOf: string): Utilization {
  const hasLogs = fleet.flights.some((f) => f.aircraftId === aircraftId && f.date <= asOf);
  if (!hasLogs) return { hoursPerDay: FALLBACK_HOURS_PER_DAY, isFallback: true };
  const from = addDays(asOf, -(UTILIZATION_WINDOW_DAYS - 1));
  return { hoursPerDay: aircraftHours(fleet, aircraftId, from, asOf) / UTILIZATION_WINDOW_DAYS, isFallback: false };
}

/** The date `remainingHours` will be used up at `hoursPerDay`; null if the part isn't flying. */
export function forecastDateForHours(remainingHours: number, hoursPerDay: number, asOf: string): string | null {
  if (remainingHours <= 0) return asOf;
  if (hoursPerDay <= 0) return null;
  return addDays(asOf, Math.ceil(remainingHours / hoursPerDay - 1e-9));
}
