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

  for (const comp of ac.components) {
    for (const e of comp.obligations) {
      const o = e.obligation;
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
  return { allowed: !reasons.some((r) => r.severity === 'block'), reasons, needsReviewCount: needsReview, checkedAt: asOf };
}
