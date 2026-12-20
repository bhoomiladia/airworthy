import { describe, expect, it } from 'vitest';
import type { DailyRunSummary, TaskSyncResult } from '../../shared/contract';
import type { FedRegSearchHit } from '../fedreg/client';
import { MAX_IMPORTS, runDaily, type DailyDeps } from './daily';

const hit = (n: string, date: string, title = 'Airworthiness Directives; Lycoming Engines'): FedRegSearchHit =>
  ({ document_number: n, title, type: 'Rule', action: 'Final rule.', publication_date: date, effective_on: null, correction_of: null }) as FedRegSearchHit;
const tasks: TaskSyncResult = { projectKey: 'FLT', created: [], alreadyTracked: 3, failed: [], remaining: 0, skippedReason: null };

function deps(over: Partial<DailyDeps> = {}) {
  const log = { imported: [] as string[], state: null as { since: string } | null, summary: null as DailyRunSummary | null };
  const d: DailyDeps = {
    today: '2026-12-21',
    makes: async () => ['Lycoming', 'McCauley'],
    importedNumbers: async () => new Set(['2026-00001']),
    search: async (make) => (make === 'Lycoming' ? [hit('2026-00003', '2026-12-18'), hit('2026-00001', '2026-12-15'), hit('2025-09999', '2025-11-01')] : [hit('2026-00002', '2026-12-17', 'Airworthiness Directives; McCauley Propeller Systems'), hit('2026-00004', '2026-12-19', 'Airworthiness Directives; Textron Aviation (Lycoming-powered)')]),
    importFr: async (n) => { log.imported.push(n); },
    syncTasks: async () => tasks,
    getState: async () => null,
    putState: async (s, summary) => { log.state = s; log.summary = summary; },
    ...over,
  };
  return { d, log };
}

describe('daily trigger', () => {
  it('first run: imports new ADs from the last 14 days whose title names the make, oldest first, then syncs tasks', async () => {
    const { d, log } = deps();
    const s = await runDaily(d);
    expect(log.imported).toEqual(['2026-00002', '2026-00003']); // not 2026-00001 (already imported), 2025-09999 (too old), 2026-00004 (title names another make)
    expect(s).toMatchObject({ at: '2026-12-21', makes: ['Lycoming', 'McCauley'], imported: ['2026-00002', '2026-00003'], deferred: 0, tasks, errors: [] });
    expect(log.state).toEqual({ since: '2026-12-21' });
  });

  it(`imports at most ${MAX_IMPORTS} a run and resumes from the first one left`, async () => {
    const many = Array.from({ length: 8 }, (_, i) => hit(`2026-1000${i}`, `2026-12-${String(10 + i).padStart(2, '0')}`));
    const { d, log } = deps({ makes: async () => ['Lycoming'], search: async () => many, getState: async () => ({ since: '2026-12-01' }) });
    const s = await runDaily(d);
    expect(log.imported).toEqual(many.slice(0, MAX_IMPORTS).map((h) => h.document_number));
    expect(s.deferred).toBe(3);
    expect(log.state).toEqual({ since: '2026-12-15' });
  });

  it('a failed search keeps the cursor, records the error, and still syncs tasks', async () => {
    const { d, log } = deps({ getState: async () => ({ since: '2026-12-10' }), search: async (m) => { if (m === 'McCauley') throw new Error('HTTP 503'); return [hit('2026-00003', '2026-12-18')]; } });
    const s = await runDaily(d);
    expect(log.imported).toEqual(['2026-00003']);
    expect(s.errors).toEqual(['Federal Register search for McCauley failed: HTTP 503']);
    expect(log.state).toEqual({ since: '2026-12-10' });
    expect(s.tasks).toBe(tasks);
  });

  it('an import or task failure is reported, not thrown', async () => {
    const { d } = deps({ importFr: async () => { throw new Error('LLM unavailable'); }, syncTasks: async () => { throw new Error('Jira 500'); } });
    const s = await runDaily(d);
    expect(s.imported).toEqual([]);
    expect(s.errors).toEqual(['Import of 2026-00002 failed: LLM unavailable', 'Import of 2026-00003 failed: LLM unavailable', 'Compliance tasks failed: Jira 500']);
    expect(s.tasks).toBeNull();
  });
});
