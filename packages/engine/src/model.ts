/**
 * Engine inputs: a plain snapshot of the fleet. The backend loads it from Forge SQL; tests build it by hand.
 * All dates are ISO `YYYY-MM-DD`. `asOf` is always passed in by the caller.
 */
import type { ComponentKind, Rule } from './dsl';

export interface EngineAircraft {
  id: string;
  registration: string;
}

export interface EngineComponent {
  id: string;
  kind: ComponentKind;
  make: string;
  model: string;
  serial: string;
  /** Total hours at the END of `baselineDate` (that day's flights included). */
  hoursAtBaseline: number;
  baselineDate: string;
}

/**
 * Install/remove log. Events take effect at the end of their day; same-day events apply in array order.
 * Each event's `componentHours` is an anchor: the component's total hours at the end of that day.
 */
export interface EngineInstallEvent {
  id: string;
  componentId: string;
  aircraftId: string | null;
  type: 'install' | 'remove';
  date: string;
  componentHours: number;
}

export interface EngineFlight {
  aircraftId: string;
  date: string;
  hours: number;
}

export interface EngineCompliance {
  id: string;
  componentId: string;
  ruleId: string;
  actionId: string;
  date: string;
  componentHours: number;
  aircraftId: string | null;
  method?: string | null;
  /** The AD's terminating action was done: the action is complied for good. */
  terminating?: boolean;
}

/** Only rules whose JSON parses reach the engine. `needs_review` rules produce `unknown` obligations. */
export interface EngineRule {
  id: string;
  status: 'approved' | 'needs_review';
  rule: Rule;
}

/** A human's answer to "does this AD (or this action) apply to this component?". */
export interface EngineApplicabilityDecision {
  componentId: string;
  ruleId: string;
  /** null = the whole AD. */
  actionId: string | null;
  applies: boolean;
}

export interface EngineSettings {
  dueSoonHours: number;
  dueSoonDays: number;
  nextAnnualMonths: number;
}

export const DEFAULT_SETTINGS: EngineSettings = { dueSoonHours: 10, dueSoonDays: 14, nextAnnualMonths: 12 };

export interface FleetState {
  aircraft: EngineAircraft[];
  components: EngineComponent[];
  events: EngineInstallEvent[];
  flights: EngineFlight[];
  compliance: EngineCompliance[];
  rules: EngineRule[];
  decisions: EngineApplicabilityDecision[];
}

export function findComponent(fleet: FleetState, id: string): EngineComponent {
  const c = fleet.components.find((x) => x.id === id);
  if (!c) throw new EngineInputError(`Unknown component ${id}`);
  return c;
}

export function findAircraft(fleet: FleetState, id: string): EngineAircraft {
  const a = fleet.aircraft.find((x) => x.id === id);
  if (!a) throw new EngineInputError(`Unknown aircraft ${id}`);
  return a;
}

/** Thrown for references to unknown ids; the resolver layer maps it to NOT_FOUND. */
export class EngineInputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'EngineInputError';
  }
}
