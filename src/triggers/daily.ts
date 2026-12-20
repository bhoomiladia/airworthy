/**
 * Daily scheduled trigger: for each distinct component make in the fleet, search the Federal Register for ADs
 * published since the last run, import the new ones (queued for extraction), then create any missing Jira compliance
 * tasks. Obligations themselves are computed at query time, so there is nothing else to recompute.
 *
 *  - Only hits whose title names the make are imported ("Airworthiness Directives; Lycoming Engines"): the search is
 *    a full-text match and also returns ADs that merely mention the make.
 *  - At most MAX_IMPORTS a run, oldest first, because each import costs an LLM extraction (Forge LLM's $1/hour quota
 *    for non-paid apps). The rest are imported on the next runs: the cursor only advances past what was imported.
 *  - First run: looks back FIRST_RUN_DAYS, not the whole archive.
 * The summary is stored in settings ('dailyRun') and shown as Capabilities.lastDailyRun.
 */
import type { DailyRunSummary, TaskSyncResult } from '../../shared/contract';
import type { FedRegSearchHit } from '../fedreg/client';

/** Settings keys: the search cursor, and the last run's summary (Capabilities.lastDailyRun). */
export const DAILY_STATE_KEY = 'dailyState';
export const DAILY_RUN_KEY = 'dailyRun';

export const MAX_IMPORTS = 5;
export const FIRST_RUN_DAYS = 14;

export type DailyState = { since: string } | null;

export type DailyDeps = {
  today: string;
  makes(): Promise<string[]>;
  importedNumbers(): Promise<Set<string>>;
  search(make: string): Promise<FedRegSearchHit[]>;
  importFr(frDocumentNumber: string): Promise<void>;
  syncTasks(): Promise<TaskSyncResult>;
  getState(): Promise<DailyState>;
  putState(state: { since: string }, summary: DailyRunSummary): Promise<void>;
};

const minusDays = (iso: string, days: number) => new Date(Date.parse(`${iso}T00:00:00Z`) - days * 86_400_000).toISOString().slice(0, 10);
const titleNames = (title: string, make: string) => new RegExp(`\\b${make.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(title);

export async function runDaily(d: DailyDeps): Promise<DailyRunSummary> {
  const state = await d.getState();
  const since = state?.since ?? minusDays(d.today, FIRST_RUN_DAYS);
  const errors: string[] = [];
  const makes = await d.makes();
  const imported = await d.importedNumbers();

  const candidates = new Map<string, FedRegSearchHit>();
  for (const make of makes) {
    try {
      for (const h of await d.search(make)) {
        if (h.publication_date >= since && titleNames(h.title, make) && !imported.has(h.document_number)) candidates.set(h.document_number, h);
      }
    } catch (e) {
      errors.push(`Federal Register search for ${make} failed: ${msg(e)}`);
    }
  }
  const queue = [...candidates.values()].sort((a, b) => a.publication_date.localeCompare(b.publication_date) || a.document_number.localeCompare(b.document_number));
  const done: string[] = [];
  let cursor = d.today;
  for (const h of queue) {
    if (done.length >= MAX_IMPORTS) {
      cursor = h.publication_date; // resume here next run (already-imported ones are skipped)
      break;
    }
    try {
      await d.importFr(h.document_number);
      done.push(h.document_number);
    } catch (e) {
      errors.push(`Import of ${h.document_number} failed: ${msg(e)}`);
    }
  }
  // Searches that failed are retried from the same date next time.
  if (errors.some((e) => e.startsWith('Federal Register search'))) cursor = since;

  let tasks: TaskSyncResult | null = null;
  try {
    tasks = await d.syncTasks();
  } catch (e) {
    errors.push(`Compliance tasks failed: ${msg(e)}`);
  }
  const summary: DailyRunSummary = { at: d.today, makes, imported: done, deferred: Math.max(0, queue.length - done.length - errors.filter((e) => e.startsWith('Import of')).length), tasks, errors };
  await d.putState({ since: cursor }, summary);
  return summary;
}

const msg = (e: unknown) => (e instanceof Error ? e.message : String(e)).slice(0, 300);
