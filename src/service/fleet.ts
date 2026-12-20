/** Pure mapping from repository records to the engine's FleetState (no Forge imports: unit-testable). */
import type { EngineSettings, FleetState } from '../../packages/engine/src';
import type { Settings } from '../../shared/contract';
import type { Snapshot } from '../db/repo';

export function toEngineFleet(s: Snapshot): FleetState {
  return {
    aircraft: s.aircraft.map((a) => ({ id: a.id, registration: a.registration })),
    components: s.components.map((c) => ({
      id: c.id, kind: c.kind, make: c.make, model: c.model, serial: c.serial, hoursAtBaseline: c.hoursAtBaseline, baselineDate: c.baselineDate,
    })),
    events: s.events.map((e) => ({ id: e.id, componentId: e.componentId, aircraftId: e.aircraftId, type: e.type, date: e.date, componentHours: e.componentHours })),
    flights: s.flights.map((f) => ({ aircraftId: f.aircraftId, date: f.date, hours: f.hours })),
    compliance: s.compliance.map((c) => ({
      id: c.id, componentId: c.componentId, ruleId: c.ruleId, actionId: c.actionId, date: c.date, componentHours: c.componentHours,
      aircraftId: c.aircraftId, method: c.method, terminating: c.terminating,
    })),
    // Only reviewed-or-pending rules with a parseable rule reach the engine.
    rules: s.rules
      .filter((r) => r.rule && (r.status === 'approved' || r.status === 'needs_review'))
      .map((r) => ({ id: r.id, status: r.status as 'approved' | 'needs_review', rule: r.rule! })),
    decisions: s.decisions.map((d) => ({ componentId: d.componentId, ruleId: d.ruleId, actionId: d.actionId, applies: d.applies })),
  };
}

export function engineSettings(s: Settings): EngineSettings {
  return { dueSoonHours: s.dueSoonHours, dueSoonDays: s.dueSoonDays, nextAnnualMonths: s.nextAnnualMonths };
}

