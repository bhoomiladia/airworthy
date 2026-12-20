/**
 * Queue consumer for extraction (manifest: consumer extract-consumer → function extractConsumer, 600 s timeout).
 * Delivery is at least once, so it only works on rules that are still queued or extracting.
 * LLM quota or rate limits: back to 'queued' and retried in 15 minutes, up to 8 times (Forge caps non-paid apps
 * at $1 of LLM usage per hour).
 */
import { chat } from '@forge/llm';
import { fillAdDocumentMeta, getAdDocument, getRuleRow, getSettings, updateRuleRow } from '../db/repo';
import type { ChatFn } from './llm';
import { RetryableLlmError } from './llm';
import { extractRule } from './pipeline';
import { enqueueExtraction, type ExtractEvent } from './queue';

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
    await updateRuleRow(rule.id, { status: r.status, ruleJson: r.ruleJson, verificationJson: r.verification, error: r.error, ...(r.status === 'approved' ? { approvedBy: 'auto-approved (all fields verified)' } : {}) });
    if (r.rule) await fillAdDocumentMeta(doc.id, r.rule.adNumber.value, r.rule.effectiveDate.value);
    const failed = r.verification.filter((v) => v.state === 'failed').length;
    console.log(`extraction ${rule.id}: ${r.status} in ${r.ms} ms, ${r.verification.length - failed}/${r.verification.length} verified, tokens in ${r.usage.inputTokens} out ${r.usage.outputTokens}`);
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

export async function extractConsumer(event: { body: ExtractEvent }): Promise<void> {
  await runExtraction(event.body, chat as unknown as ChatFn);
}
