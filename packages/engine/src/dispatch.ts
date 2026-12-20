/**
 * Dispatch check: may this aircraft fly `plannedHours` on `flightDate`?
 * Blocks if any installed part's obligation is overdue, or would be exceeded by the flight.
 * Obligations that need review (`unknown`) warn but never block, and are counted in `needsReviewCount`.
 * A flight that leaves no more than the due-soon margin also warns. Messages appear verbatim in Jira.
 */
import type { DispatchReason, DispatchVerdict } from '../../../shared/contract';
import { diffDays } from './dates';
import { h, paragraph, round1 } from './format';
import type { EngineSettings, FleetState } from './model';
import { EngineInputError } from './model';
import type { EvaluatedObligation } from './obligations';
import { evaluateAircraft } from './status';

/**
 * Largest planned hours this obligation still allows on `flightDate` (Infinity = no hour limit), or null if it
 * blocks whatever the hours (→ blockedAtAnyHours). Mirrors the blocking rules in `checkDispatch` exactly.
 */
function hoursAllowed(e: EvaluatedObligation, flightDate: string): number | null {
  const o = e.obligation;
  if (o.status === 'complied' || o.status === 'unknown' || !e.due) return Infinity;
  if (o.status === 'overdue') return null;
  const due = e.due;
  const hoursLeft = due.hours !== null ? due.hours - e.hoursNow : Infinity;
  if (hoursLeft < 0 && (due.logic === 'first' || due.date === null || flightDate > due.date)) return null; // even 0 h exceeds it
  const dateExceeded = due.date !== null && flightDate > due.date;
  if (due.logic === 'first') return dateExceeded ? null : hoursLeft;
  // 'later': blocked only when every limit it has is exceeded.
  if (due.date !== null && !dateExceeded) return Infinity;
  return due.hours === null ? null : hoursLeft;
}

function reason(e: EvaluatedObligation, severity: 'block' | 'warn', message: string, margin: number | null): DispatchReason {
  return {
    severity,
    message,
    obligationId: e.obligation.id,
    componentId: e.obligation.componentId,
    ruleId: e.obligation.ruleId,
    marginHoursAfterFlight: margin === null ? null : round1(margin),
  };
}

export function checkDispatch(
  fleet: FleetState,
  aircraftId: string,
  plannedHours: number,
  flightDate: string,
  asOf: string,
  settings: EngineSettings,
): DispatchVerdict {
  if (!(plannedHours >= 0)) throw new EngineInputError('plannedHours must be a number ≥ 0');
  const ac = evaluateAircraft(fleet, aircraftId, asOf, settings);
  const reasons: DispatchReason[] = [];
  let needsReview = 0;
  let maxHours = Infinity; // tightest hour limit; Infinity = none
  let blockedAtAnyHours = false;

  for (const comp of ac.components) {
    for (const e of comp.obligations) {
      const o = e.obligation;
      const allowedHere = hoursAllowed(e, flightDate);
      if (allowedHere === null) blockedAtAnyHours = true;
      else maxHours = Math.min(maxHours, allowedHere);
      const who = `${o.componentLabel}: AD ${o.adNumber} ${paragraph(o.actionId)}`;
      if (o.status === 'complied') continue;
      if (o.status === 'unknown' || !e.due) {
        needsReview++;
        reasons.push(reason(e, 'warn', `${o.componentLabel}: Needs review — ${o.reason}`, null));
        continue;
      }
      const due = e.due;
      if (o.status === 'overdue') {
        const detail = due.recordsGap ? 'records gap: enter last inspection to clear' : due.immediate ? 'required before further flight' : o.reason.replace(/^AD \S+ \S+: /, '').replace(/\.$/, '');
        reasons.push(reason(e, 'block', `${who} is overdue (${detail}).`, due.hours !== null ? due.hours - e.hoursNow - plannedHours : null));
        continue;
      }

      const margin = due.hours !== null ? due.hours - (e.hoursNow + plannedHours) : null;
      const hoursExceeded = margin !== null && margin < 0;
      const dateExceeded = due.date !== null && flightDate > due.date;
      const blocked = due.logic === 'first' ? hoursExceeded || dateExceeded : (due.hours === null || hoursExceeded) && (due.date === null || dateExceeded);
      const kind = o.recurring && o.lastCompliance ? 'interval' : 'compliance time';

      if (blocked) {
        if (hoursExceeded) reasons.push(reason(e, 'block', `${who} ${kind} would be exceeded by ${h(-margin!)} on this flight.`, margin));
        else reasons.push(reason(e, 'block', `${who} is due by ${due.date}, before the flight date ${flightDate}.`, margin));
        continue;
      }

      const daysLeft = due.date !== null ? diffDays(due.date, flightDate) : null;
      const soonH = margin !== null && margin <= settings.dueSoonHours;
      const soonD = daysLeft !== null && daysLeft <= settings.dueSoonDays;
      if (soonH || soonD) {
        const parts = [soonH ? `${h(margin!)} left after this flight` : null, soonD ? `due by ${due.date}` : null].filter(Boolean);
        reasons.push(reason(e, 'warn', `${who}: ${parts.join(', ')}.`, margin));
      }
    }
  }

  reasons.sort((a, b) => (a.severity !== b.severity ? (a.severity === 'block' ? -1 : 1) : (a.marginHoursAfterFlight ?? Infinity) - (b.marginHoursAfterFlight ?? Infinity)));
  // Floor to 0.1 h so the value itself always passes (hours are tenths; the epsilon absorbs float error).
  // Blocked at any hours → no meaningful limit, so null; the UI checks blockedAtAnyHours first.
  const maxDispatchHours = blockedAtAnyHours || maxHours === Infinity ? null : Math.max(0, Math.floor(maxHours * 10 + 1e-6) / 10);
  return { allowed: !reasons.some((r) => r.severity === 'block'), reasons, needsReviewCount: needsReview, maxDispatchHours, blockedAtAnyHours, checkedAt: asOf };
}
