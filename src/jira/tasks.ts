/**
 * Jira compliance tasks: one issue per (component × applicable action of an approved AD), in the project chosen in
 * Settings. Summary "AD <num> <paragraph> — <component>", body = the quoted requirement, due date = the engine's
 * forecast (or the due date), labels `airworthy` + `aw-aircraft-<REG>` when the part is installed.
 *
 * Idempotent through the compliance_task table: each (component, rule, action) is claimed before its issue is created
 * (INSERT IGNORE), so concurrent runs never create two issues. A failed create gives the claim back for the next run.
 * One issue per triple, ever: a recurring action keeps its first issue (Airworthy tracks the cycles).
 *
 * Planning is pure (unit-tested); Jira and the database are passed in.
 */
import { componentLabel, evaluateComponentStatus, installationAt } from '../../packages/engine/src';
import type { Obligation, TaskSyncResult } from '../../shared/contract';
import type { TaskClaim } from '../db/repo';
import type { Ctx } from '../service/context';
import { aircraftLabel } from './labels';

export type PlannedTask = {
  componentId: string;
  ruleId: string;
  actionId: string;
  obligationId: string;
  status: Obligation['status'];
  summary: string;
  dueDate: string | null;
  labels: string[];
  description: AdfDoc;
};

type AdfText = { type: 'text'; text: string; marks?: { type: 'strong' }[] };
type AdfBlock = { type: 'paragraph'; content: AdfText[] } | { type: 'blockquote'; content: { type: 'paragraph'; content: AdfText[] }[] };
export type AdfDoc = { type: 'doc'; version: 1; content: AdfBlock[] };

const para = (text: string, strong = false): AdfBlock => ({ type: 'paragraph', content: [{ type: 'text', text, ...(strong ? { marks: [{ type: 'strong' as const }] } : {}) }] });

/** Obligations that get a task: approved rule, applies (not 'unknown'), not complied for good. */
const TASK_STATUSES: Obligation['status'][] = ['ok', 'due_soon', 'overdue'];

/** Obligation id → Jira issue key for every created task (claims still in progress have no key yet). */
export function taskKeyMap(claims: TaskClaim[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const c of claims) if (c.jiraIssueKey) out[`${c.componentId}:${c.ruleId}:${c.actionId}`] = c.jiraIssueKey;
  return out;
}

export function planTasks(ctx: Ctx, claims: TaskClaim[]): { todo: PlannedTask[]; alreadyTracked: number } {
  const claimed = new Set(claims.map((c) => `${c.componentId}:${c.ruleId}:${c.actionId}`));
  const approved = new Set(ctx.s.rules.filter((r) => r.status === 'approved').map((r) => r.id));
  const todo: PlannedTask[] = [];
  let alreadyTracked = 0;
  for (const c of ctx.fleet.components) {
    const at = installationAt(ctx.fleet, c.id, ctx.asOf);
    const registration = at ? (ctx.s.aircraft.find((a) => a.id === at.aircraftId)?.registration ?? null) : null;
    for (const { obligation: o } of evaluateComponentStatus(ctx.fleet, c.id, ctx.asOf, ctx.engine).obligations) {
      if (!approved.has(o.ruleId) || !TASK_STATUSES.includes(o.status)) continue;
      if (claimed.has(`${o.componentId}:${o.ruleId}:${o.actionId}`)) { alreadyTracked++; continue; }
      todo.push(taskFor(o, componentLabel(c), registration, ctx.asOf));
    }
  }
  // Most urgent first, so a time-boxed run creates the issues that matter.
  const rank = { overdue: 0, due_soon: 1, ok: 2 } as Record<string, number>;
  todo.sort((a, b) => (rank[a.status] ?? 3) - (rank[b.status] ?? 3) || (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999'));
  return { todo, alreadyTracked };
}

export function taskFor(o: Obligation, label: string, registration: string | null, asOf: string): PlannedTask {
  const where = registration ? `${label} on ${registration}` : `${label} (spare, not installed)`;
  const due = o.status === 'overdue' ? asOf : (o.forecastDate ?? o.dueDate);
  return {
    componentId: o.componentId,
    ruleId: o.ruleId,
    actionId: o.actionId,
    obligationId: o.id,
    status: o.status,
    summary: `AD ${o.adNumber} ${o.paragraph} — ${label}`.slice(0, 255),
    dueDate: due,
    labels: registration ? ['airworthy', aircraftLabel(registration)] : ['airworthy'],
    description: {
      type: 'doc',
      version: 1,
      content: [
        para(o.reason),
        ...(o.actionDescription ? [para(`Action: ${o.actionDescription}`)] : []),
        para(`Requirement, quoted from AD ${o.adNumber} ${o.paragraph}:`, true),
        { type: 'blockquote', content: [{ type: 'paragraph', content: [{ type: 'text', text: o.sourceQuote || o.actionDescription || '(no quote)' }] }] },
        para(`Component: ${where}.${due ? ` Due: ${due}${o.status === 'overdue' ? ' (overdue)' : o.forecastDate ? ' (forecast from recent utilization)' : ''}.` : ''}`),
        para('Created by Airworthy. When the work is done, record compliance in Airworthy (Apps → Airworthy) so the fleet status updates. Airworthy computes deadlines; this issue does not.'),
      ],
    },
  };
}

/** Jira calls the sync needs (asApp in production, fakes in tests). */
export interface JiraTaskApi {
  /** Issue type to use ("Task" when the project has it) and the fields its create screen accepts. */
  createMeta(projectKey: string): Promise<{ issueTypeId: string; issueTypeName: string; fields: Set<string> }>;
  /** Returns the new issue key. Throws with a readable message. */
  createIssue(fields: Record<string, unknown>): Promise<string>;
}

export interface TaskStore {
  claim(componentId: string, ruleId: string, actionId: string): Promise<boolean>;
  setKey(componentId: string, ruleId: string, actionId: string, key: string): Promise<void>;
  release(componentId: string, ruleId: string, actionId: string): Promise<void>;
}

export async function syncTasks(
  ctx: Ctx,
  claims: TaskClaim[],
  jira: JiraTaskApi,
  store: TaskStore,
  opts: { budgetMs: number; now?: () => number },
): Promise<TaskSyncResult> {
  const now = opts.now ?? Date.now;
  const started = now();
  const projectKey = ctx.settings.complianceProjectKey;
  const { todo, alreadyTracked } = planTasks(ctx, claims);
  const result: TaskSyncResult = { projectKey, created: [], alreadyTracked, failed: [], remaining: todo.length, skippedReason: null };
  if (!projectKey) return { ...result, skippedReason: 'No compliance project is set. Choose one in Settings to create Jira tasks.' };
  if (!todo.length) return result;
  let meta;
  try {
    meta = await jira.createMeta(projectKey);
  } catch (e) {
    return { ...result, skippedReason: `Cannot create issues in ${projectKey}: ${message(e)}` };
  }
  for (const t of todo) {
    if (now() - started > opts.budgetMs) break;
    if (!(await store.claim(t.componentId, t.ruleId, t.actionId))) { result.alreadyTracked++; result.remaining--; continue; }
    const fields: Record<string, unknown> = { project: { key: projectKey }, issuetype: { id: meta.issueTypeId }, summary: t.summary };
    if (meta.fields.has('description')) fields.description = t.description;
    if (meta.fields.has('duedate') && t.dueDate) fields.duedate = t.dueDate;
    if (meta.fields.has('labels')) fields.labels = t.labels;
    try {
      const key = await jira.createIssue(fields);
      await store.setKey(t.componentId, t.ruleId, t.actionId, key);
      result.created.push({ issueKey: key, obligationId: t.obligationId, summary: t.summary });
    } catch (e) {
      await store.release(t.componentId, t.ruleId, t.actionId);
      result.failed.push({ obligationId: t.obligationId, error: message(e).slice(0, 300) });
    }
    result.remaining--;
  }
  return result;
}

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));
