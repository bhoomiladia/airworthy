/**
 * Install preview: what does a part bring to the aircraft it is about to be installed on?
 * Simulates the move (remove from its current aircraft, install on the target) and re-evaluates,
 * so brought obligations are forecast at the TARGET aircraft's utilization.
 */
import type { InheritancePreview, Obligation, Status } from '../../../shared/contract';
import { h, paragraph } from './format';
import { componentHoursAt, installationAt } from './hours';
import type { EngineSettings, FleetState } from './model';
import { EngineInputError, findAircraft, findComponent } from './model';
import { evaluateComponentDetailed } from './obligations';
import { evaluateAircraft, isOpen, worstObligation } from './status';

export type InstallPreview = Omit<InheritancePreview, 'component'> & { componentId: string };

/** The fleet as it would be after installing `componentId` on `aircraftId` on `date`. */
export function simulateInstall(fleet: FleetState, componentId: string, aircraftId: string, date: string, replaceComponentId?: string): FleetState {
  const hours = componentHoursAt(fleet, componentId, date);
  const from = installationAt(fleet, componentId, date);
  const events = [...fleet.events];
  if (replaceComponentId) {
    if (installationAt(fleet, replaceComponentId, date)?.aircraftId !== aircraftId) {
      throw new EngineInputError(`Component ${replaceComponentId} is not installed on that aircraft`);
    }
    const replacedHours = componentHoursAt(fleet, replaceComponentId, date);
    events.push({ id: `preview-remove-${replaceComponentId}`, componentId: replaceComponentId, aircraftId, type: 'remove', date, componentHours: replacedHours });
  }
  if (from) events.push({ id: `preview-remove-${componentId}`, componentId, aircraftId: from.aircraftId, type: 'remove', date, componentHours: hours });
  events.push({ id: `preview-install-${componentId}`, componentId, aircraftId, type: 'install', date, componentHours: hours });
  return { ...fleet, events };
}

export function previewInstall(
  fleet: FleetState,
  componentId: string,
  aircraftId: string,
  date: string,
  asOf: string,
  settings: EngineSettings,
  replaceComponentId?: string,
): InstallPreview {
  const component = findComponent(fleet, componentId);
  const target = findAircraft(fleet, aircraftId);
  const fromAt = installationAt(fleet, componentId, date);
  if (fromAt?.aircraftId === aircraftId) throw new EngineInputError(`${component.serial} is already installed on ${target.registration}`);

  const evalDate = date > asOf ? date : asOf;
  const before = evaluateAircraft(fleet, aircraftId, evalDate, settings);
  const after = simulateInstall(fleet, componentId, aircraftId, date, replaceComponentId);
  const brought = evaluateComponentDetailed(after, componentId, evalDate, settings);
  const afterStatus = evaluateAircraft(after, aircraftId, evalDate, settings);

  const recordsGaps = brought
    .filter((e) => e.due?.recordsGap)
    .map((e) => ({
      ruleId: e.obligation.ruleId,
      adNumber: e.obligation.adNumber,
      actionId: e.obligation.actionId,
      message: `No compliance record for recurring AD ${e.obligation.adNumber} ${paragraph(e.obligation.actionId)}. It counts as overdue and will block dispatch until the last compliance is recorded from the logbook.`,
    }));

  const fromAircraft = fromAt ? fleet.aircraft.find((a) => a.id === fromAt.aircraftId) : undefined;
  const obligations = brought.map((e) => e.obligation);
  return {
    componentId,
    from: fromAircraft ? { aircraftId: fromAircraft.id, registration: fromAircraft.registration } : 'spare',
    target: { aircraftId: target.id, registration: target.registration },
    broughtObligations: obligations,
    recordsGaps,
    statusBefore: before.status,
    statusAfter: afterStatus.status,
    summary: summarize(component.kind, target.registration, obligations, recordsGaps.length, before.status, afterStatus.status, afterStatus.utilization),
  };
}

function summarize(
  kind: string,
  reg: string,
  obs: Obligation[],
  gaps: number,
  before: Status,
  after: Status,
  util: { hoursPerDay: number; isFallback: boolean },
): string {
  const open = obs.filter(isOpen);
  const recurring = open.filter((o) => o.recurring).length;
  const parts: string[] = [];
  if (!open.length) parts.push(`This ${kind} brings no open AD obligations.`);
  else {
    const n = open.length;
    parts.push(`This ${kind} brings ${n} open AD obligation${n === 1 ? '' : 's'}${recurring ? ` (${recurring} recurring)` : ''}.`);
    const w = worstObligation(open)!;
    let most = `Most urgent: AD ${w.adNumber} ${w.paragraph}`;
    if (w.status === 'overdue') most += ' is overdue';
    else if (w.status === 'unknown') most += ' needs confirmation';
    else if (w.remainingHours !== null) {
      most += ` with ${h(w.remainingHours)} remaining`;
      if (util.hoursPerDay > 0) most += `, about ${Math.max(0, Math.floor(w.remainingHours / util.hoursPerDay))} days at ${reg}'s ${util.hoursPerDay.toFixed(1)} h/day${util.isFallback ? ' (assumed)' : ''}`;
    } else if (w.remainingDays !== null) most += ` due in ${w.remainingDays} days`;
    parts.push(`${most}.`);
  }
  if (gaps) parts.push(`${gaps} records gap${gaps === 1 ? '' : 's'}: recurring AD${gaps === 1 ? '' : 's'} with no compliance record.`);
  parts.push(before === after ? `${reg} stays ${after}.` : `Installing it changes ${reg} from ${before} to ${after}.`);
  return parts.join(' ');
}
