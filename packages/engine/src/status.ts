/**
 * Worst-of roll-ups. Obligation → status: overdue → grounded, due_soon → attention, unknown → unknown,
 * ok/complied → ok. Order (worst first): grounded > attention > unknown > ok.
 */
import type { Obligation, ObligationStatus, Status } from '../../../shared/contract';
import { utilization, type Utilization } from './forecast';
import { componentHoursAt, installedOn } from './hours';
import type { EngineSettings, FleetState } from './model';
import { findAircraft } from './model';
import { evaluateComponentDetailed, type EvaluatedObligation } from './obligations';

const RANK: Record<Status, number> = { ok: 0, unknown: 1, attention: 2, grounded: 3 };

export function statusOf(s: ObligationStatus): Status {
  switch (s) {
    case 'overdue':
      return 'grounded';
    case 'due_soon':
      return 'attention';
    case 'unknown':
      return 'unknown';
    default:
      return 'ok';
  }
}

export function worstStatus(statuses: Status[]): Status {
  return statuses.reduce<Status>((w, s) => (RANK[s] > RANK[w] ? s : w), 'ok');
}

/** Most urgent obligation: worst status, then least remaining hours, then fewest remaining days. */
export function worstObligation(obs: Obligation[]): Obligation | null {
  const open = obs.filter((o) => o.status !== 'complied');
  if (!open.length) return null;
  const key = (o: Obligation) => [RANK[statusOf(o.status)], -(o.remainingHours ?? Infinity), -(o.remainingDays ?? Infinity)];
  return open.reduce((w, o) => {
    const [a, b] = [key(o), key(w)];
    for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i]! > b[i]! ? o : w;
    return w;
  });
}

export function isOpen(o: Obligation): boolean {
  return o.status !== 'complied';
}

export type ComponentEvaluation = {
  componentId: string;
  since: string;
  totalHours: number;
  status: Status;
  obligations: EvaluatedObligation[];
};

export type AircraftEvaluation = {
  aircraftId: string;
  status: Status;
  components: ComponentEvaluation[];
  obligations: Obligation[];
  worstObligation: Obligation | null;
  openObligations: number;
  utilization: Utilization;
};

export function evaluateComponentStatus(fleet: FleetState, componentId: string, asOf: string, settings: EngineSettings): Omit<ComponentEvaluation, 'since'> {
  const obligations = evaluateComponentDetailed(fleet, componentId, asOf, settings);
  return {
    componentId,
    totalHours: componentHoursAt(fleet, componentId, asOf),
    status: worstStatus(obligations.map((e) => statusOf(e.obligation.status))),
    obligations,
  };
}

/** An aircraft's airworthiness, derived from the parts installed on it at `asOf`. */
export function evaluateAircraft(fleet: FleetState, aircraftId: string, asOf: string, settings: EngineSettings): AircraftEvaluation {
  findAircraft(fleet, aircraftId);
  const components = installedOn(fleet, aircraftId, asOf).map(({ componentId, since }) => ({
    ...evaluateComponentStatus(fleet, componentId, asOf, settings),
    since,
  }));
  const obligations = components.flatMap((c) => c.obligations.map((e) => e.obligation));
  return {
    aircraftId,
    status: worstStatus(components.map((c) => c.status)),
    components,
    obligations,
    worstObligation: worstObligation(obligations),
    openObligations: obligations.filter(isOpen).length,
    utilization: utilization(fleet, aircraftId, asOf),
  };
}
