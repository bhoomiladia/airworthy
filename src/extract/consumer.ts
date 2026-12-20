/**
 * Queue consumer for extraction (manifest: consumer extract-consumer → function extractConsumer, 600 s timeout).
 * Delivery is at least once, so it only works on rules that are still queued or extracting.
 * LLM quota or rate limits: back to 'queued' and retried in 15 minutes, up to 8 times (Forge caps non-paid apps
 * at $1 of LLM usage per hour).
 */
import { chat } from '@forge/llm';
import { fillAdDocumentMeta, getAdDocument, getRuleRow, getSetting, getSettings, putSetting, updateRuleRow } from '../db/repo';
import { evalKey } from '../eval/trigger';
import type { ChatFn } from './llm';
import { RetryableLlmError } from './llm';
import { extractRule } from './pipeline';
import { runTaskSync } from '../jira/jiraApi';
import { enqueueEval, enqueueExtraction, type EvalEvent, type ExtractEvent, type TaskSyncEvent } from './queue';

const RETRY_DELAY_SECONDS = 900;
const MAX_ATTEMPTS = 8;

export async function runExtraction(event: ExtractEvent, chatFn: ChatFn): Promise<void> {
  const rule = await getRuleRow(event.ruleId);
  if (!rule || (rule.status !== 'queued' && rule.status !== 'extracting')) return;
  const doc = await getAdDocument(rule.adId);
  if (!doc) {
    await updateRuleRow(rule.id, { status: 'failed', error: 'The AD text is missing.' });
    return;
  }
  await updateRuleRow(rule.id, { status: 'extracting', error: null });
  const settings = await getSettings();
  try {
    const r = await extractRule({ adText: doc.rawText, title: doc.title, frDocumentNumber: doc.frDocumentNumber, knownEffectiveDate: doc.effectiveDate, autoApproveVerified: settings.autoApproveVerified }, chatFn);
    await updateRuleRow(rule.id, { status: r.status, ruleJson: r.ruleJson, verificationJson: { fields: r.verification, coverage: r.coverage }, error: r.error, ...(r.status === 'approved' ? { approvedBy: 'auto-approved (all fields verified)' } : {}) });
    if (r.rule) await fillAdDocumentMeta(doc.id, r.rule.adNumber.value, r.rule.effectiveDate.value);
    const failed = r.verification.filter((v) => v.state === 'failed').length;
    console.log(`extraction ${rule.id}: ${r.status} in ${r.ms} ms, ${r.verification.length - failed}/${r.verification.length} verified, ${r.coverage.length} coverage warnings, tokens in ${r.usage.inputTokens} out ${r.usage.outputTokens}`);
  } catch (e) {
    if (e instanceof RetryableLlmError && event.attempt + 1 < MAX_ATTEMPTS) {
      await updateRuleRow(rule.id, { status: 'queued', error: `LLM usage limit reached; retrying in ${RETRY_DELAY_SECONDS / 60} minutes (attempt ${event.attempt + 2} of ${MAX_ATTEMPTS}).` });
      await enqueueExtraction(rule.id, event.attempt + 1, RETRY_DELAY_SECONDS);
      return;
    }
    await updateRuleRow(rule.id, { status: 'failed', error: `Extraction failed: ${e instanceof Error ? e.message : String(e)}` });
    console.error(`extraction ${rule.id} failed`, e);
  }
}

/** TEMPORARY: eval extraction. Same pipeline; the result goes to the settings table for scripts/eval.ts. */
export async function runEvalExtraction(event: EvalEvent, chatFn: ChatFn): Promise<void> {
  const input = await getSetting<{ id: string; text: string; title: string | null; frDocumentNumber: string | null; effectiveDate: string | null }>(evalKey('in', event.evalId));
  if (!input) return;
  try {
    const r = await extractRule({ adText: input.text, title: input.title, frDocumentNumber: input.frDocumentNumber, knownEffectiveDate: input.effectiveDate, autoApproveVerified: false }, chatFn);
    await putSetting(evalKey('out', event.evalId), { status: r.status, rule: r.ruleJson, verification: r.verification.map(({ path, state, reason }) => ({ path, state, reason })), coverage: r.coverage.map(({ kind, value, paragraph }) => ({ kind, value, paragraph })), error: r.error, usage: r.usage, ms: r.ms, attempts: event.attempt + 1 });
    console.log(`eval ${event.evalId}: ${r.status} in ${r.ms} ms, tokens in ${r.usage.inputTokens} out ${r.usage.outputTokens}`);
  } catch (e) {
    if (e instanceof RetryableLlmError && event.attempt + 1 < MAX_ATTEMPTS) {
      await enqueueEval(event.evalId, event.attempt + 1, RETRY_DELAY_SECONDS);
      return;
    }
    await putSetting(evalKey('out', event.evalId), { status: 'failed', rule: null, verification: [], error: String(e), usage: null, ms: null, attempts: event.attempt + 1 });
  }
}

export async function extractConsumer(event: { body: ExtractEvent | EvalEvent | TaskSyncEvent }): Promise<void> {
  const body = event.body;
  if ('kind' in body && body.kind === 'tasks') {
    const r = await runTaskSync(500_000);
    console.log(`task sync: created ${r.created.length}, failed ${r.failed.length}, remaining ${r.remaining}${r.skippedReason ? `, skipped: ${r.skippedReason}` : ''}`);
    return;
  }
  if ('kind' in body && body.kind === 'eval') await runEvalExtraction(body, chat as unknown as ChatFn);
  else await runExtraction(body as ExtractEvent, chat as unknown as ChatFn);
}
