/**
 * Component hours and installation history, derived from the install/remove log and aircraft flight logs.
 *
 * A component accrues an aircraft's flight hours only for the days it was installed on that aircraft.
 * This is what makes obligations follow the part.
 *
 * Convention (one rule, no same-day ambiguity): install/remove events take effect at the END of their day.
 * A flight on day F counts for the part if the part was on that aircraft at the end of day F−1.
 * Anchors — the baseline and every install/remove event — are total hours at the end of their day.
 * Hours at date D = latest anchor ≤ D + flights after the anchor day on the aircraft the part was on.
 */
import type { EngineInstallEvent, FleetState } from './model';
import { findComponent } from './model';
import { addDays } from './dates';

export function eventsFor(fleet: FleetState, componentId: string): EngineInstallEvent[] {
  // Stable sort: same-day events keep log order.
  return fleet.events.filter((e) => e.componentId === componentId).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}

export type Installation = { aircraftId: string; since: string };

/** Where the component is at the end of `date` (null = spare / removed / never installed). */
export function installationAt(fleet: FleetState, componentId: string, date: string): Installation | null {
  const evs = eventsFor(fleet, componentId).filter((e) => e.date <= date);
  const last = evs[evs.length - 1];
  if (!last || last.type === 'remove' || !last.aircraftId) return null;
  return { aircraftId: last.aircraftId, since: last.date };
}

/** Components installed on an aircraft at the end of `date`. */
export function installedOn(fleet: FleetState, aircraftId: string, date: string): { componentId: string; since: string }[] {
  return fleet.components
    .map((c) => ({ c, at: installationAt(fleet, c.id, date) }))
    .filter((x) => x.at?.aircraftId === aircraftId)
    .map((x) => ({ componentId: x.c.id, since: x.at!.since }));
}

function flightHours(fleet: FleetState, aircraftId: string, fromInclusive: string, toInclusive: string): number {
  return fleet.flights
    .filter((f) => f.aircraftId === aircraftId && f.date >= fromInclusive && f.date <= toInclusive)
    .reduce((sum, f) => sum + f.hours, 0);
}

/**
 * Total component hours at the end of `date`.
 * Before the baseline date the history is unknown and the baseline hours are returned.
 */
export function componentHoursAt(fleet: FleetState, componentId: string, date: string): number {
  const c = findComponent(fleet, componentId);
  if (date < c.baselineDate) return c.hoursAtBaseline;

  // Latest anchor at or before `date`: an install/remove event since the baseline, else the baseline.
  const lastEvent = [...eventsFor(fleet, componentId)].reverse().find((e) => e.date <= date && e.date >= c.baselineDate);
  const anchor = lastEvent ? { date: lastEvent.date, hours: lastEvent.componentHours } : { date: c.baselineDate, hours: c.hoursAtBaseline };

  // No events between the anchor and `date`, so the part stayed where it was at the end of the anchor day.
  const at = installationAt(fleet, componentId, anchor.date);
  if (!at) return anchor.hours;
  return anchor.hours + flightHours(fleet, at.aircraftId, addDays(anchor.date, 1), date);
}

/** Hours flown by an aircraft in [from, to]. */
export function aircraftHours(fleet: FleetState, aircraftId: string, from: string, to: string): number {
  return flightHours(fleet, aircraftId, from, to);
}
