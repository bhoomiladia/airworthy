/**
 * Request context: one consistent snapshot of the data, the engine's view of it, settings, and `asOf`.
 * Plus the DTO mappers that turn engine output into the shapes in shared/contract.ts.
 */
import {
  componentHoursAt,
  componentLabel,
  evaluateAircraft,
  evaluateComponentStatus,
  installationAt,
  isOpen,
  matchDetail,
  round1,
  worstObligation,
  type EngineSettings,
  type FleetState,
} from '../../packages/engine/src';
import type {
  AircraftDetail,
  AircraftSummary,
  ApplicabilityDecisionDTO,
  ComplianceRecordDTO,
  ComponentDetail,
  ComponentSummary,
  InstallEventDTO,
  InstalledComponent,
  Settings,
} from '../../shared/contract';
import { getSettings, loadSnapshot, type EventRec, type Snapshot } from '../db/repo';
import { today } from './clock';
import { engineSettings, toEngineFleet } from './fleet';
import { AppError } from './errors';

export type Ctx = { s: Snapshot; fleet: FleetState; settings: Settings; engine: EngineSettings; asOf: string };

export async function loadCtx(): Promise<Ctx> {
  const [s, settings] = await Promise.all([loadSnapshot(), getSettings()]);
  return { s, fleet: toEngineFleet(s), settings, engine: engineSettings(settings), asOf: today() };
}

// ---------- lookups ----------
export function aircraftRec(ctx: Ctx, id: string) {
  const a = ctx.s.aircraft.find((x) => x.id === id);
  if (!a) throw new AppError('NOT_FOUND', `Aircraft ${id} not found`);
  return a;
}

export function componentRec(ctx: Ctx, id: string) {
  const c = ctx.s.components.find((x) => x.id === id);
  if (!c) throw new AppError('NOT_FOUND', `Component ${id} not found`);
  return c;
}

export function ruleRec(ctx: Ctx, id: string) {
  const r = ctx.s.rules.find((x) => x.id === id);
  if (!r) throw new AppError('NOT_FOUND', `Rule ${id} not found`);
  return r;
}

export function adNumberOfRule(ctx: Ctx, ruleId: string): string {
  const r = ctx.s.rules.find((x) => x.id === ruleId);
  return r?.rule?.adNumber.value ?? ctx.s.docs.find((d) => d.id === r?.adId)?.adNumber ?? 'unknown';
}

function registration(ctx: Ctx, aircraftId: string | null): string | null {
  return aircraftId ? (ctx.s.aircraft.find((a) => a.id === aircraftId)?.registration ?? null) : null;
}

// ---------- DTOs ----------
export function aircraftSummary(ctx: Ctx, id: string): AircraftSummary {
  const a = aircraftRec(ctx, id);
  const ev = evaluateAircraft(ctx.fleet, id, ctx.asOf, ctx.engine);
  return {
    id: a.id,
    registration: a.registration,
    make: a.make,
    model: a.model,
    status: ev.status,
    worstObligation: ev.worstObligation,
    openObligations: ev.openObligations,
    installedComponents: ev.components.length,
    utilizationHoursPerDay: round1(ev.utilization.hoursPerDay),
    utilizationIsFallback: ev.utilization.isFallback,
  };
}

export function installEventDTO(ctx: Ctx, e: EventRec): InstallEventDTO {
  const c = ctx.s.components.find((x) => x.id === e.componentId);
  return {
    id: e.id,
    componentId: e.componentId,
    componentLabel: c ? componentLabel(c) : e.componentId,
    aircraftId: e.aircraftId,
    aircraftRegistration: registration(ctx, e.aircraftId),
    type: e.type,
    date: e.date,
    componentHours: round1(e.componentHours),
    note: e.note,
  };
}

const newestFirst = <T extends { date: string }>(xs: T[]) => [...xs].reverse().sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));

export function aircraftDetail(ctx: Ctx, id: string): AircraftDetail {
  const a = aircraftRec(ctx, id);
  const ev = evaluateAircraft(ctx.fleet, id, ctx.asOf, ctx.engine);
  const components: InstalledComponent[] = ev.components.map((ce) => {
    const c = componentRec(ctx, ce.componentId);
    return { id: c.id, kind: c.kind, make: c.make, model: c.model, serial: c.serial, totalHours: round1(ce.totalHours), status: ce.status, installedSince: ce.since };
  });
  const from = ctx.s.flights.filter((f) => f.aircraftId === id && f.date <= ctx.asOf);
  return {
    ...aircraftSummary(ctx, id),
    serial: a.serial,
    components,
    obligations: ev.obligations,
    history: newestFirst(ctx.s.events.filter((e) => e.aircraftId === id)).map((e) => installEventDTO(ctx, e)),
    recentFlights: newestFirst(from).slice(0, 30).map((f) => ({ date: f.date, hours: round1(f.hours) })),
  };
}

export function componentSummary(ctx: Ctx, id: string): ComponentSummary {
  const c = componentRec(ctx, id);
  const ev = evaluateComponentStatus(ctx.fleet, id, ctx.asOf, ctx.engine);
  const at = installationAt(ctx.fleet, id, ctx.asOf);
  return {
    id: c.id,
    kind: c.kind,
    make: c.make,
    model: c.model,
    serial: c.serial,
    location: at ? { aircraftId: at.aircraftId, registration: registration(ctx, at.aircraftId)! } : 'spare',
    totalHours: round1(componentHoursAt(ctx.fleet, id, ctx.asOf)),
    status: ev.status,
    openObligations: ev.obligations.filter((o) => isOpen(o.obligation)).length,
  };
}

export function complianceDTO(ctx: Ctx, componentId: string): ComplianceRecordDTO[] {
  return newestFirst(ctx.s.compliance.filter((r) => r.componentId === componentId)).map((r) => ({
    id: r.id,
    ruleId: r.ruleId,
    adNumber: adNumberOfRule(ctx, r.ruleId),
    actionId: r.actionId,
    date: r.date,
    componentHours: round1(r.componentHours),
    aircraftRegistration: registration(ctx, r.aircraftId),
    method: r.method,
    jiraIssueKey: r.jiraIssueKey,
    terminating: r.terminating,
  }));
}

export function componentDetail(ctx: Ctx, id: string): ComponentDetail {
  const ev = evaluateComponentStatus(ctx.fleet, id, ctx.asOf, ctx.engine);
  const decisions: ApplicabilityDecisionDTO[] = ctx.s.decisions
    .filter((d) => d.componentId === id)
    .map((d) => ({ ruleId: d.ruleId, adNumber: adNumberOfRule(ctx, d.ruleId), actionId: d.actionId, applies: d.applies, note: d.note, decidedBy: d.decidedBy, decidedAt: d.decidedAt }));
  return {
    ...componentSummary(ctx, id),
    movements: newestFirst(ctx.s.events.filter((e) => e.componentId === id)).map((e) => installEventDTO(ctx, e)),
    compliance: complianceDTO(ctx, id),
    obligations: ev.obligations.map((o) => o.obligation),
    applicability: decisions,
  };
}

/** Components a rule matches ('yes' or 'unknown'), for RuleDetail.matches and RuleSummary.matchedComponents. */
export function ruleMatches(ctx: Ctx, ruleId: string): { componentId: string; componentLabel: string; result: 'yes' | 'unknown' }[] {
  const r = ctx.s.rules.find((x) => x.id === ruleId);
  if (!r?.rule) return [];
  return ctx.fleet.components.flatMap((c) => {
    const m = matchDetail(r.rule!, c).result;
    return m === 'no' ? [] : [{ componentId: c.id, componentLabel: componentLabel(c), result: m }];
  });
}

export { worstObligation };
