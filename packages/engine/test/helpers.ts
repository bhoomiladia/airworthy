/**
 * Test builders. Rules here are SYNTHETIC (fictional AD numbers 2099-xx-xx) so tests never assert
 * regulatory facts. Real ADs are covered by the verified fixtures in fixtures/.
 */
import type { Action, Applicability, ComponentKind, Grounded, Rule, Threshold } from '../src/dsl';
import { DEFAULT_SETTINGS, type EngineFlight, type FleetState } from '../src/model';
import { addDays } from '../src/dates';

export const settings = DEFAULT_SETTINGS;

export function g<T>(value: T, quote: string | null = null): Grounded<T> {
  return { value, quote, source: 'human' };
}

export function applies(kind: ComponentKind, make: string, models: string[], extra: Partial<Applicability> = {}): Applicability {
  return { componentKind: kind, make: g(make), models: g(models), ...extra };
}

export function action(id: string, thresholds: Threshold[], logic: 'first' | 'later' = 'first', extra: Partial<Action> = {}): Action {
  return { id, description: g(`Synthetic action ${id}`, `quote ${id}`), initial: g({ thresholds, logic }, `initial ${id}`), ...extra };
}

export function rule(adNumber: string, effectiveDate: string, applicability: Applicability[], actions: Action[]): Rule {
  return { adNumber: g(adNumber), effectiveDate: g(effectiveDate), applicability, actions };
}

export function emptyFleet(): FleetState {
  return { aircraft: [], components: [], events: [], flights: [], compliance: [], rules: [], decisions: [] };
}

/** `count` consecutive days of `hours` each, starting at `from`. */
export function daily(aircraftId: string, from: string, count: number, hours: number): EngineFlight[] {
  return Array.from({ length: count }, (_, i) => ({ aircraftId, date: addDays(from, i), hours }));
}
