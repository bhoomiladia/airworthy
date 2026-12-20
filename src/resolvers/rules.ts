/**
 * AD rule resolvers: search, import (queued extraction), review (edit, approve, reject).
 * importAd returns at once; the extract-queue consumer fills in the rule. Poll getRule or listRules.
 */
import { z } from 'zod';
import type { FieldVerification, RuleDetail, RuleSummary } from '../../shared/contract';
import { parseRule } from '../../packages/engine/src';
import { getAdDocument, getRuleRow, insertAdDocument, insertRule, updateRuleRow } from '../db/repo';
import { markHumanEdits } from '../extract/edits';
import { enqueueExtraction, enqueueTaskSync } from '../extract/queue';
import { coverageReport, readVerification, unacknowledged, verifyRule } from '../extract/coverage';
import { fetchDocument, FedRegError, searchAds } from '../fedreg/client';
import { fedRegFetch } from '../fedreg/forgeFetch';
import { AppError } from '../service/errors';
import { loadCtx, ruleMatches, ruleRec, type Ctx } from '../service/context';
import { id, isoDate, parse } from '../service/validate';
import type { Handlers } from './types';

const ruleStatus = z.enum(['queued', 'extracting', 'needs_review', 'approved', 'rejected', 'failed']);

function verification(v: unknown): FieldVerification[] {
  return readVerification(v).fields;
}

function summary(ctx: Ctx, ruleId: string): RuleSummary {
  const r = ruleRec(ctx, ruleId);
  const doc = ctx.s.docs.find((d) => d.id === r.adId);
  const v = verification(r.verificationJson);
  return {
    id: r.id,
    adId: r.adId,
    adNumber: r.rule?.adNumber.value ?? doc?.adNumber ?? null,
    title: doc?.title ?? null,
    status: r.status,
    verifiedCount: v.filter((x) => x.state === 'verified' || x.state === 'human').length,
    failedCount: v.filter((x) => x.state === 'failed').length,
    coverageWarningCount: unacknowledged(readVerification(r.verificationJson).coverage ?? []),
    matchedComponents: ruleMatches(ctx, r.id).length,
    updatedAt: r.updatedAt,
    error: r.error,
  };
}

async function detail(ruleId: string): Promise<RuleDetail> {
  const ctx = await loadCtx();
  const r = ruleRec(ctx, ruleId);
  const doc = await getAdDocument(r.adId);
  const stored = readVerification(r.verificationJson);
  const adText = doc?.rawText ?? '';
  // Rows stored before the coverage check: compute it now (pure, from the rule and the AD text) and store it, so
  // listRules (which does not load AD text) shows the same count from then on.
  let coverageWarnings = stored.coverage;
  if (!coverageWarnings) {
    coverageWarnings = r.rule && adText ? coverageReport(r.rule, adText) : [];
    if (r.rule && adText) await updateRuleRow(r.id, { verificationJson: { fields: stored.fields, coverage: coverageWarnings }, touch: false });
  }
  return { ...summary(ctx, r.id), coverageWarningCount: unacknowledged(coverageWarnings), rule: r.rule, verification: stored.fields, coverageWarnings, adText, matches: ruleMatches(ctx, r.id) };
}

/** Create a queued rule for an AD document and start extraction. */
async function queueRule(adId: string, isDemo: boolean): Promise<string> {
  const ruleId = await insertRule({ adId, status: 'queued', ruleJson: null, verificationJson: null, isDemo });
  try {
    await enqueueExtraction(ruleId);
  } catch (e) {
    await updateRuleRow(ruleId, { status: 'failed', error: `Could not start extraction: ${e instanceof Error ? e.message : String(e)}. Enter the rule by hand.` });
  }
  return ruleId;
}

const importPayload = z.union([
  z.object({ frDocumentNumber: z.string().trim().regex(/^[A-Z0-9][A-Z0-9-]{3,24}$/i, 'a Federal Register document number like 2010-3113') }).strict(),
  z.object({
    pastedText: z.string().min(200, 'paste the full AD text (at least 200 characters)').max(500_000),
    title: z.string().trim().max(500).optional(),
    effectiveDate: isoDate.optional(),
  }).strict(),
]);

export const ruleHandlers: Handlers<'listRules' | 'getRule' | 'searchFedReg' | 'importAd' | 'updateRule' | 'approveRule' | 'rejectRule' | 'acknowledgeCoverage'> = {
  async listRules(payload) {
    const p = parse(z.object({ status: ruleStatus.optional() }), payload);
    const ctx = await loadCtx();
    return ctx.s.rules.filter((r) => !p.status || r.status === p.status).map((r) => summary(ctx, r.id));
  },

  async getRule(payload) {
    const p = parse(z.object({ id }), payload);
    return detail(p.id);
  },

  async searchFedReg(payload) {
    const p = parse(z.object({ make: z.string().trim().min(2).max(64), limit: z.number().int().min(1).max(50).optional() }), payload);
    const ctx = await loadCtx();
    let hits;
    try {
      hits = await searchAds(fedRegFetch, p.make, p.limit ?? 20);
    } catch (e) {
      throw new AppError('UNAVAILABLE', `The Federal Register could not be reached (${e instanceof Error ? e.message : String(e)}). Paste the AD text instead.`);
    }
    const imported = new Set(ctx.s.docs.map((d) => d.frDocumentNumber).filter(Boolean));
    return hits.map((h) => ({
      frDocumentNumber: h.document_number,
      title: h.title,
      adNumber: null,
      publicationDate: h.publication_date,
      effectiveDate: h.effective_on ?? null,
      alreadyImported: imported.has(h.document_number),
    }));
  },

  async importAd(payload) {
    const p = parse(importPayload, payload);
    if ('pastedText' in p) {
      const adId = await insertAdDocument({ frDocumentNumber: null, adNumber: null, title: p.title || null, effectiveDate: p.effectiveDate ?? null, source: 'paste', rawText: p.pastedText.replace(/\u0000/g, '').replace(/\r\n?/g, '\n'), isDemo: false });
      return { adId, ruleId: await queueRule(adId, false) };
    }
    const ctx = await loadCtx();
    const existing = ctx.s.docs.find((d) => d.frDocumentNumber === p.frDocumentNumber);
    if (existing) {
      // Cached by Federal Register number: reuse the text; return the live rule, or start a new extraction if the last one was rejected.
      const live = ctx.s.rules.find((r) => r.adId === existing.id && r.status !== 'rejected');
      return { adId: existing.id, ruleId: live ? live.id : await queueRule(existing.id, existing.isDemo) };
    }
    let doc;
    try {
      doc = await fetchDocument(fedRegFetch, p.frDocumentNumber);
    } catch (e) {
      if (e instanceof FedRegError) throw new AppError(e.code, e.message);
      throw new AppError('UNAVAILABLE', `The Federal Register could not be reached (${e instanceof Error ? e.message : String(e)}). Paste the AD text instead.`);
    }
    const adId = await insertAdDocument({ frDocumentNumber: doc.meta.document_number, adNumber: null, title: doc.meta.title, effectiveDate: doc.meta.effective_on ?? null, source: 'fedreg', rawText: doc.text, isDemo: false });
    return { adId, ruleId: await queueRule(adId, false) };
  },

  async updateRule(payload) {
    const p = parse(z.object({ id, rule: z.unknown() }), payload);
    const ctx = await loadCtx();
    const r = ruleRec(ctx, p.id);
    if (r.status === 'queued' || r.status === 'extracting') throw new AppError('CONFLICT', 'This rule is still being extracted. Wait for it to finish.');
    const parsed = parseRule(p.rule);
    if (!parsed.ok) throw new AppError('VALIDATION', `The rule does not match the schema: ${parsed.issues.slice(0, 5).join('; ')}`);
    const rule = markHumanEdits(r.rule, parsed.rule);
    const doc = await getAdDocument(r.adId);
    await updateRuleRow(r.id, { status: 'needs_review', ruleJson: rule, verificationJson: verifyRule(rule, doc?.rawText ?? '', undefined, readVerification(r.verificationJson).acknowledgements), error: null });
    return detail(r.id);
  },

  async acknowledgeCoverage(payload, caller) {
    const p = parse(z.object({ id, keys: z.array(z.string().min(1).max(200)).min(1).max(50), note: z.string().trim().min(3, 'say why (at least 3 characters)').max(1000).nullable() }), payload);
    const ctx = await loadCtx();
    const r = ruleRec(ctx, p.id);
    if (r.status === 'queued' || r.status === 'extracting') throw new AppError('CONFLICT', 'This rule is still being extracted. Wait for it to finish.');
    if (!r.rule) throw new AppError('VALIDATION', 'There is no valid rule, so there are no coverage warnings to acknowledge.');
    // Make sure the stored coverage exists (older rows compute it on first read).
    const before = await detail(r.id);
    const known = new Set(before.coverageWarnings.map((c) => c.key));
    const unknownKeys = p.keys.filter((k) => !known.has(k));
    if (unknownKeys.length) throw new AppError('VALIDATION', `No coverage warning ${unknownKeys.slice(0, 3).join(', ')} on this rule.`);
    const stored = readVerification((await getRuleRow(r.id))?.verificationJson ?? null);
    const acks = { ...stored.acknowledgements };
    for (const k of p.keys) {
      if (p.note === null) delete acks[k];
      else acks[k] = { note: p.note, by: caller.accountId, at: new Date().toISOString() };
    }
    await updateRuleRow(r.id, { verificationJson: { fields: stored.fields, coverage: stored.coverage ?? before.coverageWarnings, acknowledgements: acks }, touch: false });
    return detail(r.id);
  },

  async approveRule(payload, caller) {
    const p = parse(z.object({ id, overrideFailed: z.boolean().optional() }), payload);
    const ctx = await loadCtx();
    const r = ruleRec(ctx, p.id);
    if (r.status === 'approved') return detail(r.id);
    if (r.status !== 'needs_review') throw new AppError('CONFLICT', `Only a rule in review can be approved; this one is ${r.status.replace('_', ' ')}.`);
    if (!r.rule) throw new AppError('VALIDATION', 'There is no valid rule to approve yet. Edit it so it matches the schema, then approve.');
    const failed = verification(r.verificationJson).filter((v) => v.state === 'failed');
    if (failed.length && !p.overrideFailed) {
      throw new AppError('VALIDATION', `${failed.length} field${failed.length === 1 ? '' : 's'} failed verification (${failed.slice(0, 3).map((f) => f.path).join(', ')}${failed.length > 3 ? ', …' : ''}). Fix them, or approve with overrideFailed.`);
    }
    await updateRuleRow(r.id, { status: 'approved', approvedBy: caller.accountId, error: null });
    // Create the Jira compliance tasks for this AD in the background (no-op without a compliance project).
    await enqueueTaskSync().catch((e) => console.warn(`could not queue a task sync after approval: ${String(e)}`));
    return detail(r.id);
  },

  async rejectRule(payload) {
    const p = parse(z.object({ id }), payload);
    const ctx = await loadCtx();
    const r = ruleRec(ctx, p.id);
    if (r.status === 'queued' || r.status === 'extracting') throw new AppError('CONFLICT', 'This rule is still being extracted. Wait for it to finish.');
    await updateRuleRow(r.id, { status: 'rejected' });
    return summary(await loadCtx(), r.id);
  },
};
