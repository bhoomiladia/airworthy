/** Dispatch resolvers: in-app check and the Jira issue panel / validator path. */
import api, { route } from '@forge/api';
import { z } from 'zod';
import { checkDispatch as engineCheck } from '../../packages/engine/src';
import type { DispatchVerdict } from '../../shared/contract';
import { parseBookingLabels } from '../jira/labels';
import { today } from '../service/clock';
import { AppError } from '../service/errors';
import { aircraftRec, loadCtx, type Ctx } from '../service/context';
import { hours, id, isoDate, parse } from '../service/validate';
import type { Handlers } from './types';

function verdictFor(ctx: Ctx, aircraftId: string, plannedHours: number, flightDate: string): DispatchVerdict {
  return engineCheck(ctx.fleet, aircraftId, plannedHours, flightDate, ctx.asOf, ctx.engine);
}

/** Dispatch verdict for a Jira issue, from its labels. Exported for the workflow validator (M4). */
export async function dispatchForLabels(labels: string[]): Promise<DispatchVerdict & { aircraftRegistration: string | null; plannedHours: number | null }> {
  const { registration, plannedHours, conflict } = parseBookingLabels(labels);
  const note = (message: string, severity: 'warn' | 'block' = 'warn'): DispatchVerdict['reasons'][number] => ({ severity, message, obligationId: null, componentId: null, ruleId: null, marginHoursAfterFlight: null });
  if (conflict) {
    // Never check a guessed aircraft or duration: the booking is blocked until one label of each kind is kept.
    return { allowed: false, reasons: [note(conflict, 'block')], needsReviewCount: 0, maxDispatchHours: null, blockedAtAnyHours: true, checkedAt: today(), aircraftRegistration: null, plannedHours: null };
  }
  const ctx = await loadCtx();
  if (!registration) {
    return { allowed: true, reasons: [note('No aw-aircraft-<REG> label on this issue, so Airworthy did not check it.')], needsReviewCount: 0, maxDispatchHours: null, blockedAtAnyHours: false, checkedAt: ctx.asOf, aircraftRegistration: null, plannedHours };
  }
  const aircraft = ctx.s.aircraft.find((a) => a.registration === registration);
  if (!aircraft) {
    return { allowed: true, reasons: [note(`Aircraft ${registration} is not in Airworthy, so it was not checked.`)], needsReviewCount: 0, maxDispatchHours: null, blockedAtAnyHours: false, checkedAt: ctx.asOf, aircraftRegistration: registration, plannedHours };
  }
  const v = verdictFor(ctx, aircraft.id, plannedHours ?? 0, ctx.asOf);
  const reasons = plannedHours === null ? [...v.reasons, note('No aw-hours-<N> label: checked for 0 planned hours (overdue items only).')] : v.reasons;
  return { ...v, reasons, aircraftRegistration: registration, plannedHours };
}

export const dispatchHandlers: Handlers<'checkDispatch' | 'dispatchForIssue'> = {
  async checkDispatch(payload) {
    const p = parse(
      z.object({ aircraftId: id.optional(), registration: z.string().trim().toUpperCase().optional(), plannedHours: hours.max(24), flightDate: isoDate.optional() })
        .refine((x) => x.aircraftId || x.registration, 'give aircraftId or registration'),
      payload,
    );
    const ctx = await loadCtx();
    const aircraft = p.aircraftId ? aircraftRec(ctx, p.aircraftId) : ctx.s.aircraft.find((a) => a.registration === p.registration);
    if (!aircraft) throw new AppError('NOT_FOUND', `Aircraft ${p.registration} not found`);
    return verdictFor(ctx, aircraft.id, p.plannedHours, p.flightDate ?? ctx.asOf);
  },

  async dispatchForIssue(payload) {
    const p = parse(z.object({ issueKey: z.string().trim().regex(/^[A-Z][A-Z0-9_]+-\d+$/, 'must be an issue key like FLT-12') }), payload);
    const res = await api.asUser().requestJira(route`/rest/api/3/issue/${p.issueKey}?fields=labels`);
    if (res.status === 404) throw new AppError('NOT_FOUND', `Issue ${p.issueKey} not found`);
    if (!res.ok) throw new AppError('UNAVAILABLE', `Jira returned HTTP ${res.status} for ${p.issueKey}`);
    const issue = (await res.json()) as { fields?: { labels?: string[] } };
    return dispatchForLabels(issue.fields?.labels ?? []);
  },
};
