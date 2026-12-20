/** AD rule resolvers. Read-only in M2; import, extraction and review arrive in M3. */
import { fetch } from '@forge/api';
import { z } from 'zod';
import type { FieldVerification, RuleDetail, RuleSummary } from '../../shared/contract';
import { getAdDocument } from '../db/repo';
import { searchAds } from '../fedreg/client';
import { AppError } from '../service/errors';
import { loadCtx, ruleMatches, ruleRec, type Ctx } from '../service/context';
import { id, parse } from '../service/validate';
import type { Handlers } from './types';

const ruleStatus = z.enum(['queued', 'extracting', 'needs_review', 'approved', 'rejected', 'failed']);

function verification(v: unknown): FieldVerification[] {
  return Array.isArray(v) ? (v as FieldVerification[]) : [];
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
    matchedComponents: ruleMatches(ctx, r.id).length,
    updatedAt: r.updatedAt,
    error: r.error,
  };
}

const notYet = (what: string) => async (): Promise<never> => {
  throw new AppError('UNAVAILABLE', `${what} arrives in backend milestone M3; see HANDOFF.md.`);
};

export const ruleHandlers: Handlers<'listRules' | 'getRule' | 'searchFedReg' | 'importAd' | 'updateRule' | 'approveRule' | 'rejectRule'> = {
  async listRules(payload) {
    const p = parse(z.object({ status: ruleStatus.optional() }), payload);
    const ctx = await loadCtx();
    return ctx.s.rules.filter((r) => !p.status || r.status === p.status).map((r) => summary(ctx, r.id));
  },

  async getRule(payload) {
    const p = parse(z.object({ id }), payload);
    const ctx = await loadCtx();
    const r = ruleRec(ctx, p.id);
    const doc = await getAdDocument(r.adId);
    const detail: RuleDetail = {
      ...summary(ctx, r.id),
      rule: r.rule,
      verification: verification(r.verificationJson),
      adText: doc?.rawText ?? '',
      matches: ruleMatches(ctx, r.id),
    };
    return detail;
  },

  async searchFedReg(payload) {
    const p = parse(z.object({ make: z.string().trim().min(2).max(64), limit: z.number().int().min(1).max(50).optional() }), payload);
    const ctx = await loadCtx();
    let hits;
    try {
      hits = await searchAds((url) => fetch(url), p.make, p.limit ?? 20);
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

  importAd: notYet('AD import'),
  updateRule: notYet('Rule editing'),
  approveRule: notYet('Rule approval'),
  rejectRule: notYet('Rule rejection'),
};
