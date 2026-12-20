/**
 * Obligations: for each (component, rule, action), when is it due, and what is its status right now?
 *
 *  - No compliance record → initial thresholds, resolved against the AD's effective date and the
 *    component's hours at that date, combined with the action's logic (first = earliest, later = latest).
 *  - Complied and recurring → next due = last compliance + repeat interval.
 *  - Complied and one-time (or terminating action done) → complied.
 *
 * Everything is computed from inputs; `asOf` is always passed in.
 */
import type { Obligation, ObligationStatus } from '../../../shared/contract';
import { matchDetail } from './applicability';
import { addDays, addMonths, diffDays, maxDate, minDate } from './dates';
import type { Action, Logic, Rule } from './dsl';
import { forecastDateForHours, utilization } from './forecast';
import { componentLabel, days, h, hoursText, paragraph, round1 } from './format';
import { componentHoursAt, installationAt } from './hours';
import type { EngineCompliance, EngineComponent, EngineRule, EngineSettings, FleetState } from './model';
import { findComponent } from './model';

/** When an action is due. Hours are component total hours; dates are ISO. */
export type Due = {
  logic: Logic;
  hours: number | null;
  date: string | null;
  /** Due immediately ("before further flight", or a records gap): overdue until complied. */
  immediate: boolean;
  /** Recurring AD, no compliance record, and even the earliest possible first deadline has passed (or can't be bounded). */
  recordsGap: boolean;
  /** Undatable event that may make it due ("next oil change"). */
  event: string | null;
  /** Approximation a human should confirm. */
  review: string | null;
};

/** An obligation plus the internals that dispatch and inheritance need. */
export type EvaluatedObligation = {
  obligation: Obligation;
  due: Due | null;
  hoursNow: number;
  /** Applicability is confirmed (match 'yes' or a human said it applies). */
  applicable: boolean;
  hasCompliance: boolean;
};

/** Resolve the initial thresholds of an action. */
export function initialDue(rule: Rule, action: Action, hoursAtEffective: number, settings: EngineSettings): Due {
  const eff = rule.effectiveDate.value;
  const hours: number[] = [];
  const dates: string[] = [];
  const events: string[] = [];
  let immediate = false;
  let review: string | null = null;

  for (const t of action.initial.value.thresholds) {
    switch (t.kind) {
      case 'hoursAfterEffective':
        hours.push(hoursAtEffective + t.hours);
        break;
      case 'monthsAfterEffective':
        dates.push(addMonths(eff, t.months));
        break;
      case 'daysAfterEffective':
        dates.push(addDays(eff, t.days));
        break;
      case 'componentTotalHours':
        hours.push(t.hours);
        break;
      case 'calendarDate':
        dates.push(t.date);
        break;
      case 'nextAnnual':
        dates.push(addMonths(eff, settings.nextAnnualMonths));
        review = `"Next annual inspection" approximated as ${settings.nextAnnualMonths} months after the effective date.`;
        break;
      case 'beforeFurtherFlight':
        immediate = true;
        hours.push(hoursAtEffective);
        dates.push(eff);
        break;
      case 'event':
        events.push(t.event);
        break;
    }
  }
  const logic = action.initial.value.logic;
  const pickHours = logic === 'first' ? Math.min : Math.max;
  return {
    logic,
    hours: hours.length ? pickHours(...hours) : null,
    date: logic === 'first' ? minDate(dates) : maxDate(dates),
    immediate,
    recordsGap: false,
    event: events.length ? events.join(' or ') : null,
    review,
  };
}

/** Next due after a compliance record, for a recurring action. Null hours and date = event-driven only. */
export function repeatDue(action: Action, last: EngineCompliance): Due {
  const r = action.repeat!.value;
  return {
    logic: r.logic,
    hours: r.hours !== undefined ? last.componentHours + r.hours : null,
    date: r.months !== undefined ? addMonths(last.date, r.months) : null,
    immediate: false,
    recordsGap: false,
    event: r.event ?? null,
    review: null,
  };
}

/**
 * Earliest possible initial due when the part's hours on the effective date are not recorded.
 * They lie in [current hours − hours flown since the effective date, current hours]. Flights before the part's
 * baseline are unknown, so hours flown since then are bounded only by its total hours, and the lower bound is 0.
 * The deadline is evaluated across the range (both ends; every threshold is non-decreasing in those hours) and
 * the earliest is kept: conservative, never optimistic.
 */
export function earliestInitialDue(rule: Rule, action: Action, hoursNow: number, flownSinceEffectiveUpperBound: number, settings: EngineSettings): Due {
  const lo = Math.max(0, hoursNow - flownSinceEffectiveUpperBound);
  const a = initialDue(rule, action, lo, settings);
  const b = initialDue(rule, action, hoursNow, settings);
  const hours = a.hours === null ? b.hours : b.hours === null ? a.hours : Math.min(a.hours, b.hours);
  return { ...a, hours, date: minDate([a.date, b.date].filter((d): d is string => d !== null)), immediate: a.immediate || b.immediate };
}

type Evaluation = { status: ObligationStatus; remainingHours: number | null; remainingDays: number | null };

/** Status of a due at the current hours and date. */
export function evaluateDue(due: Due, hoursNow: number, asOf: string, settings: EngineSettings): Evaluation {
  const remainingHours = due.hours !== null ? round1(due.hours - hoursNow) : null;
  const remainingDays = due.date !== null ? diffDays(due.date, asOf) : null;
  if (due.immediate) {
    // Before the AD takes effect, "before further flight" is a date; from then on it grounds the part.
    if (remainingDays !== null && remainingDays > 0) {
      return { status: remainingDays <= settings.dueSoonDays ? 'due_soon' : 'ok', remainingHours: null, remainingDays };
    }
    return { status: 'overdue', remainingHours, remainingDays };
  }
  if (due.event || (remainingHours === null && remainingDays === null)) return { status: 'unknown', remainingHours, remainingDays };

  const hOver = remainingHours !== null && remainingHours < 0;
  const dOver = remainingDays !== null && remainingDays < 0;
  const hSoon = remainingHours !== null && remainingHours <= settings.dueSoonHours;
  const dSoon = remainingDays !== null && remainingDays <= settings.dueSoonDays;

  let overdue: boolean;
  let soon: boolean;
  if (due.logic === 'first') {
    overdue = hOver || dOver;
    soon = hSoon || dSoon;
  } else {
    overdue = (remainingHours === null || hOver) && (remainingDays === null || dOver);
    soon = (remainingHours === null || hSoon) && (remainingDays === null || dSoon);
  }
  return { status: overdue ? 'overdue' : soon ? 'due_soon' : 'ok', remainingHours, remainingDays };
}

function latestCompliance(fleet: FleetState, componentId: string, ruleId: string, actionId: string): EngineCompliance | null {
  const recs = fleet.compliance
    .filter((r) => r.componentId === componentId && r.ruleId === ruleId && r.actionId === actionId)
    .sort((a, b) => (a.date !== b.date ? (a.date < b.date ? -1 : 1) : a.componentHours - b.componentHours));
  return recs[recs.length - 1] ?? null;
}

function decisionFor(fleet: FleetState, componentId: string, ruleId: string, actionId: string): boolean | null {
  const forAction = fleet.decisions.find((d) => d.componentId === componentId && d.ruleId === ruleId && d.actionId === actionId);
  if (forAction) return forAction.applies;
  const forRule = fleet.decisions.find((d) => d.componentId === componentId && d.ruleId === ruleId && d.actionId === null);
  return forRule ? forRule.applies : null;
}

function registration(fleet: FleetState, aircraftId: string | null): string | null {
  return aircraftId ? (fleet.aircraft.find((a) => a.id === aircraftId)?.registration ?? null) : null;
}

/** Combine an hours forecast and a calendar due date into one forecast date, per the due's logic. */
function forecastDate(due: Due, remainingHours: number | null, hoursPerDay: number, asOf: string): string | null {
  const byHours = remainingHours !== null ? forecastDateForHours(remainingHours, hoursPerDay, asOf) : null;
  const candidates = [byHours, due.date].filter((d): d is string => d !== null);
  if (due.logic === 'first') return minDate(candidates);
  // 'later': unknown if the hours side can't be forecast.
  if (remainingHours !== null && byHours === null) return null;
  return maxDate(candidates);
}

function describeRemaining(e: Evaluation, due: Due): string {
  const parts: string[] = [];
  if (e.remainingHours !== null) parts.push(e.remainingHours < 0 ? `${h(-e.remainingHours)} over` : `${h(e.remainingHours)} remaining`);
  if (e.remainingDays !== null) parts.push(e.remainingDays < 0 ? `${days(-e.remainingDays)} past the due date` : `${days(e.remainingDays)} to the due date`);
  const joiner = due.logic === 'first' ? ' or ' : ' and ';
  const tail = parts.length > 1 ? (due.logic === 'first' ? ', whichever comes first' : ', whichever comes later') : '';
  return parts.join(joiner) + tail;
}

/** Evaluate one action of one rule for one component. Returns null when the rule does not apply. */
export function evaluateAction(
  fleet: FleetState,
  component: EngineComponent,
  er: EngineRule,
  action: Action,
  asOf: string,
  settings: EngineSettings,
): EvaluatedObligation | null {
  const { rule } = er;
  const match = matchDetail(rule, component);
  const decision = decisionFor(fleet, component.id, er.id, action.id);
  if (decision === false) return null;
  if (match.result === 'no' && decision !== true) return null;

  const hoursNow = componentHoursAt(fleet, component.id, asOf);
  const at = installationAt(fleet, component.id, asOf);
  const util = at ? utilization(fleet, at.aircraftId, asOf) : { hoursPerDay: 0, isFallback: false };
  const last = latestCompliance(fleet, component.id, er.id, action.id);
  const ad = `AD ${rule.adNumber.value} ${paragraph(action.id)}`;
  const recurring = action.repeat !== undefined;
  const rep = action.repeat?.value;

  const base: Obligation = {
    id: `${component.id}:${er.id}:${action.id}`,
    componentId: component.id,
    componentLabel: componentLabel(component),
    ruleId: er.id,
    adNumber: rule.adNumber.value,
    actionId: action.id,
    paragraph: paragraph(action.id),
    actionDescription: action.description.value,
    status: 'unknown',
    remainingHours: null,
    remainingDays: null,
    dueHours: null,
    dueDate: null,
    forecastDate: null,
    lastCompliance: last
      ? { date: last.date, componentHours: round1(last.componentHours), aircraftRegistration: registration(fleet, last.aircraftId) }
      : null,
    recurring,
    intervalHours: rep?.hours ?? null,
    intervalMonths: rep?.months ?? null,
    eventNote: null,
    sourceQuote: (last && recurring ? action.repeat!.quote : action.initial.quote) ?? action.description.quote,
    reason: '',
  };
  const unknown = (reason: string, applicable: boolean): EvaluatedObligation => ({
    obligation: { ...base, status: 'unknown', reason: `${ad}: ${reason}` },
    due: null,
    hoursNow,
    applicable,
    hasCompliance: last !== null,
  });

  if (er.status === 'needs_review') return unknown('the extracted rule is awaiting human review.', false);
  if (match.result === 'unknown' && decision !== true) return unknown(`may apply — ${match.reason} Confirm applicability.`, false);
  if (action.condition && decision !== true) return unknown(`applies only if: ${action.condition.value} Confirm applicability.`, false);

  // Complied for good?
  if (last && (last.terminating || !recurring)) {
    const how = last.terminating ? 'terminating action done' : 'one-time action';
    return {
      obligation: { ...base, status: 'complied', reason: `${ad}: complied on ${last.date} at ${h(last.componentHours)} (${how}).` },
      due: null,
      hoursNow,
      applicable: true,
      hasCompliance: true,
    };
  }

  // No compliance record for a recurring AD, and the part's history starts after the AD took effect, so its hours
  // on the effective date are not recorded. Use the earliest possible first deadline. Not reached yet → evaluate
  // normally against it. Reached, or impossible to bound → records gap: overdue, blocks dispatch until the last
  // inspection is entered.
  const eff = rule.effectiveDate.value;
  let earliestBasis: string | null = null;
  if (!last && recurring && component.baselineDate > eff) {
    const early = earliestInitialDue(rule, action, hoursNow, hoursNow, settings);
    const has = `part has ${hoursText(hoursNow)}`;
    const deadline = [early.hours !== null ? hoursText(early.hours) : null, early.date].filter((x) => x !== null).join(early.logic === 'first' ? ' or ' : ' and ');
    const gap = (detail: string): EvaluatedObligation => ({
      obligation: { ...base, status: 'overdue', reason: `${ad}: records gap: enter last inspection to clear. No compliance record, and ${detail}.` },
      due: { logic: 'first', hours: null, date: null, immediate: true, recordsGap: true, event: null, review: null },
      hoursNow,
      applicable: true,
      hasCompliance: false,
    });
    if (early.event) return gap(`the first-inspection deadline depends on "${early.event}", so it can't be bounded (${has})`);
    if (early.immediate) return gap(`the AD requires it before further flight from ${eff} (${has})`);
    if (early.hours === null && early.date === null) return gap(`the first-inspection deadline can't be bounded (${has})`);
    const ev = evaluateDue(early, hoursNow, asOf, settings);
    if (ev.status === 'overdue') return gap(`the earliest possible first inspection was due at ${deadline} (${has})`);
    earliestBasis = `first inspection due at ${deadline} (${has}; earliest possible deadline, because its hours on ${eff} are not recorded)`;
  }

  const due = last
    ? repeatDue(action, last)
    : earliestBasis
      ? earliestInitialDue(rule, action, hoursNow, hoursNow, settings)
      : initialDue(rule, action, componentHoursAt(fleet, component.id, eff), settings);

  // Event deadlines ("at the next overhaul", "at every oil change"): the engine never dates an event.
  if (due.event) {
    const quote = last ? action.repeat?.quote : action.initial.quote;
    const says = quote ? `the AD says "${quote}"` : `due ${due.event}`;
    return {
      obligation: {
        ...base,
        status: 'unknown',
        eventNote: due.event,
        reason: `${ad}: ${last ? `last done ${last.date}; ` : ''}${says}. Airworthy cannot date "${due.event}" — confirm manually.`,
      },
      due,
      hoursNow,
      applicable: true,
      hasCompliance: last !== null,
    };
  }

  const e = evaluateDue(due, hoursNow, asOf, settings);
  const obligation: Obligation = {
    ...base,
    status: e.status,
    remainingHours: e.remainingHours,
    remainingDays: e.remainingDays,
    dueHours: due.hours !== null ? round1(due.hours) : null,
    dueDate: due.date,
    forecastDate: e.status === 'unknown' ? null : forecastDate(due, e.remainingHours, util.hoursPerDay, asOf),
  };

  let reason: string;
  if (due.immediate) reason = `${ad}: required before further flight.`;
  else {
    reason = `${ad}: ${earliestBasis ? `${earliestBasis}; ` : ''}${describeRemaining(e, due)}.`;
    if (obligation.forecastDate && e.status !== 'overdue' && at) {
      reason += ` Forecast ${obligation.forecastDate} at ${util.hoursPerDay.toFixed(1)} h/day${util.isFallback ? ' (assumed)' : ''}.`;
    }
  }
  if (due.review) reason += ` ${due.review}`;
  return { obligation: { ...obligation, reason }, due, hoursNow, applicable: true, hasCompliance: last !== null };
}

/** All obligations for one component at `asOf`. */
export function evaluateComponentDetailed(fleet: FleetState, componentId: string, asOf: string, settings: EngineSettings): EvaluatedObligation[] {
  const component = findComponent(fleet, componentId);
  const out: EvaluatedObligation[] = [];
  for (const er of fleet.rules) {
    for (const action of er.rule.actions) {
      const ev = evaluateAction(fleet, component, er, action, asOf, settings);
      if (ev) out.push(ev);
    }
  }
  return out;
}

export function evaluateComponent(fleet: FleetState, componentId: string, asOf: string, settings: EngineSettings): Obligation[] {
  return evaluateComponentDetailed(fleet, componentId, asOf, settings).map((e) => e.obligation);
}
