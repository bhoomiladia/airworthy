/**
 * TEMPORARY dev-only web trigger for scripts/eval.ts (removed before the backend-handoff tag; see HANDOFF.md).
 * Forge does not authenticate web trigger URLs, so every request must carry `Authorization: Bearer <EVAL_TOKEN>`,
 * where EVAL_TOKEN is an encrypted Forge variable. Without the variable the trigger answers 404.
 *
 * Actions (POST, JSON body):
 *  - { action: 'start', docs: [{ id, text, title?, frDocumentNumber?, effectiveDate? }] } → queues eval extractions.
 *    Inputs and results live in the settings table, never in ad_rule, so they do not reach the rule list or fleet.
 *  - { action: 'results', ids: string[] } → { [id]: EvalResult | null }
 *  - { action: 'importFr', frDocumentNumber } → the real importAd path (for a fresh AD on the review screen).
 *  - { action: 'getRule', id } → RuleDetail, to inspect that import.
 *  - { action: 'rejectRule', id } → reject it (a re-import then queues a fresh extraction).
 *  - { action: 'call', name, payload } → any resolver, for scripts/capture-mocks.ts (no user context: resolvers that
 *    call Jira as the user, listProjects and dispatchForIssue, are not available here).
 *  - { action: 'jira', method?, path, body? } → asApp Jira REST under /rest/api/3/ (M4 live checks).
 *  - { action: 'validate', event } → the real workflow validator handler on a validator event.
 *  - { action: 'daily' } → run the daily trigger now.
 */
import { createHash, timingSafeEqual } from 'node:crypto';
import { getSetting, putSetting } from '../db/repo';
import { enqueueEval } from '../extract/queue';
import { ruleHandlers } from '../resolvers/rules';
import type { ResolverName } from '../../shared/contract';
import { toResult } from '../service/errors';

type Req = { method: string; body?: string; headers?: Record<string, string[] | undefined> };
type Res = { statusCode: number; headers: Record<string, string[]>; body: string };

const reply = (statusCode: number, body: unknown): Res => ({ statusCode, headers: { 'Content-Type': ['application/json'] }, body: JSON.stringify(body) });
const digest = (s: string) => createHash('sha256').update(s).digest();

export function authorized(header: string | undefined, token: string | undefined): boolean {
  if (!token || !header?.startsWith('Bearer ')) return false;
  return timingSafeEqual(digest(header.slice(7)), digest(token));
}

export const evalKey = (kind: 'in' | 'out', id: string) => `eval:${kind}:${id}`.slice(0, 64);

export async function evalTrigger(req: Req): Promise<Res> {
  const token = process.env.EVAL_TOKEN;
  if (!token) return reply(404, { error: 'not found' });
  const auth = req.headers?.authorization?.[0] ?? req.headers?.Authorization?.[0];
  if (!authorized(auth, token)) return reply(401, { error: 'unauthorized' });
  if (req.method !== 'POST') return reply(405, { error: 'POST only' });
  let body: { action?: string; docs?: { id: string; text: string; title?: string; frDocumentNumber?: string; effectiveDate?: string }[]; ids?: string[]; frDocumentNumber?: string; id?: string };
  try {
    body = JSON.parse(req.body ?? '{}');
  } catch {
    return reply(400, { error: 'body must be JSON' });
  }

  if (body.action === 'start' && Array.isArray(body.docs)) {
    let i = 0;
    for (const d of body.docs) {
      await putSetting(evalKey('in', d.id), { id: d.id, text: d.text, title: d.title ?? null, frDocumentNumber: d.frDocumentNumber ?? null, effectiveDate: d.effectiveDate ?? null });
      await putSetting(evalKey('out', d.id), null);
      await enqueueEval(d.id, 0, Math.min(900, i++ * 20)); // spread the calls; the LLM quota is per hour
    }
    return reply(202, { queued: body.docs.length });
  }
  if (body.action === 'results' && Array.isArray(body.ids)) {
    const out: Record<string, unknown> = {};
    for (const id of body.ids) out[id] = await getSetting(evalKey('out', id));
    return reply(200, out);
  }
  if (body.action === 'importFr' && body.frDocumentNumber) {
    return reply(200, await toResult(() => ruleHandlers.importAd({ frDocumentNumber: body.frDocumentNumber! }, { accountId: null })));
  }
  if (body.action === 'getRule' && body.id) {
    return reply(200, await toResult(() => ruleHandlers.getRule({ id: body.id! }, { accountId: null })));
  }
  if (body.action === 'call' && typeof (body as { name?: string }).name === 'string') {
    const { name, payload } = body as unknown as { name: ResolverName; payload: unknown };
    const { handlers } = await import('../resolvers'); // lazy: keeps @forge/llm out of the unit tests
    if (!(name in handlers)) return reply(400, { error: `unknown resolver ${name}` });
    const fn = handlers[name] as (p: unknown, c: { accountId: string | null }) => Promise<unknown>;
    return reply(200, await toResult(() => fn(payload ?? {}, { accountId: null })));
  }
  if (body.action === 'jira') {
    const { method = 'GET', path, body: jiraBody } = body as unknown as { method?: string; path: string; body?: unknown };
    if (typeof path !== 'string' || !path.startsWith('/rest/api/3/')) return reply(400, { error: 'path must start with /rest/api/3/' });
    const api = (await import('@forge/api')).default;
    const { assumeTrustedRoute } = await import('@forge/api');
    const res = await api.asApp().requestJira(assumeTrustedRoute(path), { method, headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, ...(jiraBody ? { body: JSON.stringify(jiraBody) } : {}) });
    const text = await res.text();
    return reply(200, { status: res.status, body: text ? JSON.parse(text) : null });
  }
  if (body.action === 'validate') {
    const { validatorHandler } = await import('../triggers/handlers');
    return reply(200, await validatorHandler((body as unknown as { event: never }).event));
  }
  if (body.action === 'daily') {
    const { dailyHandler } = await import('../triggers/handlers');
    await dailyHandler();
    return reply(200, await getSetting('dailyRun'));
  }
  if (body.action === 'rejectRule' && body.id) {
    return reply(200, await toResult(() => ruleHandlers.rejectRule({ id: body.id! }, { accountId: null })));
  }
  return reply(400, { error: 'unknown action' });
}
