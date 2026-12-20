import { describe, expect, it } from 'vitest';
import type { TaskClaim } from '../db/repo';
import { demoCtx } from '../test/demoCtx';
import { planTasks, syncTasks, type JiraTaskApi, type TaskStore } from './tasks';

const TODAY = '2026-12-21';

function fakeJira(opts: { fields?: string[]; failOn?: (fields: Record<string, unknown>) => boolean } = {}) {
  const created: Record<string, unknown>[] = [];
  const api: JiraTaskApi = {
    async createMeta() {
      return { issueTypeId: '10001', issueTypeName: 'Task', fields: new Set(opts.fields ?? ['summary', 'description', 'duedate', 'labels']) };
    },
    async createIssue(fields) {
      if (opts.failOn?.(fields)) throw new Error('Jira returned HTTP 400 (summary: too long)');
      created.push(fields);
      return `FLT-${created.length}`;
    },
  };
  return { api, created };
}

function memStore(initial: TaskClaim[] = []) {
  const rows = new Map(initial.map((c) => [`${c.componentId}:${c.ruleId}:${c.actionId}`, c.jiraIssueKey]));
  const store: TaskStore = {
    async claim(c, r, a) { const k = `${c}:${r}:${a}`; if (rows.has(k)) return false; rows.set(k, null); return true; },
    async setKey(c, r, a, key) { rows.set(`${c}:${r}:${a}`, key); },
    async release(c, r, a) { const k = `${c}:${r}:${a}`; if (rows.get(k) === null) rows.delete(k); },
  };
  const claims = (): TaskClaim[] => [...rows].map(([k, key]) => { const [componentId, ruleId, actionId] = k.split(':') as [string, string, string]; return { componentId, ruleId, actionId, jiraIssueKey: key }; });
  return { store, rows, claims };
}

describe('compliance tasks', () => {
  it('plans one task per applicable action of an approved AD; none for needs-review (unknown) obligations', () => {
    const { todo } = planTasks(demoCtx(TODAY), []);
    expect(todo.length).toBeGreaterThan(0);
    expect(todo.every((t) => t.ruleId === 'demo-rule-2010-04-05')).toBe(true); // AD 2026-22-13 is 'may apply' on the engines
    expect(new Set(todo.map((t) => t.obligationId)).size).toBe(todo.length);
    expect(todo[0]!.status).toBe('overdue'); // most urgent first: N561AW's records gap
  });

  it('summary, labels, due date and the quoted requirement follow the spec', () => {
    const { todo } = planTasks(demoCtx(TODAY), []);
    const spare = todo.find((t) => t.componentId === 'demo-prop-spare')!;
    expect(spare.summary).toBe('AD 2010-04-05 (n) — Propeller 776120');
    expect(spare.labels).toEqual(['airworthy']); // spare: no aircraft label
    expect(spare.dueDate).toBeNull(); // a spare does not fly: no forecast, and the AD has no calendar limit
    expect(todo.find((t) => t.componentId === 'demo-prop-n734aw')!.dueDate).toMatch(/^\d{4}-\d{2}-\d{2}$/); // forecast
    const n561 = todo.find((t) => t.componentId === 'demo-prop-n561aw')!;
    expect(n561.labels).toEqual(['airworthy', 'aw-aircraft-N561AW']);
    expect(n561.dueDate).toBe(TODAY); // overdue → due today
    const quote = n561.description.content.find((b) => b.type === 'blockquote')!;
    expect(JSON.stringify(quote)).toMatch(/upon reaching 1,500 operating hours TSN/); // the AD's own words
    expect(JSON.stringify(n561.description)).toMatch(/Action: Visual and dye-penetrant inspection/);
  });

  it('creates the issues, then is idempotent: a second run creates nothing', async () => {
    const ctx = demoCtx(TODAY, { complianceProjectKey: 'FLT' });
    const { api, created } = fakeJira();
    const mem = memStore();
    const first = await syncTasks(ctx, mem.claims(), api, mem.store, { budgetMs: 60_000 });
    expect(first.created.length).toBe(planTasks(ctx, []).todo.length);
    expect(first).toMatchObject({ projectKey: 'FLT', failed: [], remaining: 0, skippedReason: null });
    expect(created[0]).toMatchObject({ project: { key: 'FLT' }, issuetype: { id: '10001' }, labels: ['airworthy', 'aw-aircraft-N561AW'] });
    const second = await syncTasks(ctx, mem.claims(), api, mem.store, { budgetMs: 60_000 });
    expect(second.created).toEqual([]);
    expect(second.alreadyTracked).toBe(first.created.length);
    expect(created.length).toBe(first.created.length);
  });

  it('a claim held by a concurrent run is not created twice', async () => {
    const ctx = demoCtx(TODAY, { complianceProjectKey: 'FLT' });
    const { api, created } = fakeJira();
    const mem = memStore();
    const stale: TaskClaim[] = []; // this run read the claims before the other run wrote them
    const [o] = planTasks(ctx, []).todo;
    await mem.store.claim(o!.componentId, o!.ruleId, o!.actionId);
    const r = await syncTasks(ctx, stale, api, mem.store, { budgetMs: 60_000 });
    expect(created.some((f) => f.summary === o!.summary)).toBe(false);
    expect(r.alreadyTracked).toBe(1);
  });

  it('a refused create gives the claim back (retried next run); fields the screen lacks are left out', async () => {
    const ctx = demoCtx(TODAY, { complianceProjectKey: 'FLT' });
    const { api, created } = fakeJira({ fields: ['summary'], failOn: (f) => String(f.summary).includes('776120') });
    const mem = memStore();
    const r = await syncTasks(ctx, mem.claims(), api, mem.store, { budgetMs: 60_000 });
    expect(r.failed).toEqual([{ obligationId: 'demo-prop-spare:demo-rule-2010-04-05:n', error: 'Jira returned HTTP 400 (summary: too long)' }]);
    expect(mem.rows.has('demo-prop-spare:demo-rule-2010-04-05:n')).toBe(false);
    expect(created.every((f) => !('duedate' in f) && !('labels' in f) && !('description' in f))).toBe(true);
  });

  it('no compliance project → nothing created, with a reason', async () => {
    const { api, created } = fakeJira();
    const r = await syncTasks(demoCtx(TODAY), [], api, memStore().store, { budgetMs: 60_000 });
    expect(r.skippedReason).toMatch(/No compliance project/);
    expect(created).toEqual([]);
  });

  it('stops at the time budget and reports what remains', async () => {
    const ctx = demoCtx(TODAY, { complianceProjectKey: 'FLT' });
    const { api } = fakeJira();
    let t = 0;
    const r = await syncTasks(ctx, [], api, memStore().store, { budgetMs: 1500, now: () => (t += 1000) });
    expect(r.created.length).toBe(1);
    expect(r.remaining).toBe(planTasks(ctx, []).todo.length - 1);
  });
});

describe('taskKeyMap (Capabilities.complianceTaskKeys)', () => {
  it('maps obligation ids to existing issue keys and leaves out claims still being created', async () => {
    const { taskKeyMap } = await import('./tasks');
    expect(taskKeyMap([
      { componentId: 'demo-prop-n561aw', ruleId: 'demo-rule-2010-04-05', actionId: 'n', jiraIssueKey: 'AWD-1' },
      { componentId: 'demo-prop-spare', ruleId: 'demo-rule-2010-04-05', actionId: 'n', jiraIssueKey: null },
    ])).toEqual({ 'demo-prop-n561aw:demo-rule-2010-04-05:n': 'AWD-1' });
  });

  it('keys match the obligation ids the engine produces', () => {
    const ctx = demoCtx(TODAY);
    const ids = planTasks(ctx, []).todo.map((t) => t.obligationId);
    expect(ids).toContain('demo-prop-n561aw:demo-rule-2010-04-05:n');
  });
});
