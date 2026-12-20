/**
 * Jira workflow validator (Forge preview module, company-managed projects by default).
 * Contract (developer.atlassian.com, jira-workflow-validator, checked 2026-12-20): the function receives
 * `{ issue: { id, key }, modifiedFields?, user, transition, context }` and returns `{ result, errorMessage? }`.
 *
 *  - Several different `aw-aircraft-` (or `aw-hours-`) labels → fail: "Booking has several aircraft labels (N734AW,
 *    N561AW): keep one." Airworthy never picks one.
 *  - No `aw-aircraft-<REG>` label, or an aircraft Airworthy doesn't know → pass: unrelated workflows never break.
 *  - Labelled and the dispatch check blocks → fail with the first one or two reasons.
 *  - Labelled but the check itself cannot run (labels unreadable, database error) → fail with "could not check".
 *    An admin added this validator to the workflow on purpose, so an unchecked flight does not go through silently.
 * Labels come from `modifiedFields.labels` when the transition screen changes them, otherwise from the stored issue.
 */
import type { DispatchVerdict } from '../../shared/contract';
import { parseBookingLabels } from './labels';

export type ValidatorEvent = {
  issue?: { id?: string; key?: string };
  modifiedFields?: { labels?: string[] | null } & Record<string, unknown>;
};
export type ValidatorResult = { result: boolean; errorMessage?: string };

export type ValidatorDeps = {
  /** The stored issue's labels. */
  readLabels(issueKey: string): Promise<string[]>;
  /** Dispatch verdict for labels (src/resolvers/dispatch.ts dispatchForLabels). */
  verdict(labels: string[]): Promise<DispatchVerdict & { aircraftRegistration: string | null; plannedHours: number | null }>;
};

export async function validateTransition(event: ValidatorEvent, deps: ValidatorDeps): Promise<ValidatorResult> {
  const key = event.issue?.key ?? event.issue?.id ?? 'this issue';
  let labels: string[];
  try {
    const mf = event.modifiedFields;
    // Present in modifiedFields = changed on this transition; null = cleared (an empty array field).
    labels = mf && 'labels' in mf ? (mf.labels ?? []) : event.issue?.key || event.issue?.id ? await deps.readLabels((event.issue.key ?? event.issue.id)!) : [];
  } catch (e) {
    return { result: false, errorMessage: `Airworthy could not read the labels of ${key} (${short(e)}). Try again, or ask a Jira admin.` };
  }
  const { registration, conflict } = parseBookingLabels(labels);
  if (conflict) return { result: false, errorMessage: `Airworthy: ${conflict}` };
  if (!registration) return { result: true };
  let v;
  try {
    v = await deps.verdict(labels);
  } catch (e) {
    return { result: false, errorMessage: `Airworthy could not check ${registration} (${short(e)}). Try again before dispatching.` };
  }
  if (v.allowed) return { result: true };
  const blocks = v.reasons.filter((r) => r.severity === 'block').map((r) => r.message);
  const hours = v.plannedHours === null ? '' : ` for a ${v.plannedHours} h flight`;
  const more = blocks.length > 2 ? ` (+${blocks.length - 2} more in Airworthy)` : '';
  return { result: false, errorMessage: `Airworthy: ${registration} is not airworthy${hours}. ${blocks.slice(0, 2).join(' ')}${more}`.slice(0, 1000) };
}

const short = (e: unknown) => (e instanceof Error ? e.message : String(e)).slice(0, 200);
