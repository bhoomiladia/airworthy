/** Capabilities, settings, Jira projects, and demo seed/reset. */
import api, { route } from '@forge/api';
import { list as listModels } from '@forge/llm';
import { z } from 'zod';
import {
  deleteDemoData, getSetting, listTaskClaims, getSettings, insertAdDocument, insertAircraft, insertCompliance, insertComponent, insertEvent,
  insertFlights, insertRule, putSetting, saveSettings, upsertDecision,
} from '../db/repo';
import type { DailyRunSummary } from '../../shared/contract';
import { buildDemoData } from '../demo/data';
import { taskKeyMap } from '../jira/tasks';
import { DAILY_RUN_KEY } from '../triggers/daily';
import { verifyRule } from '../extract/coverage';
import { FEDREG_HOST } from '../fedreg/client';
import { fedRegFetch } from '../fedreg/forgeFetch';
import { today } from '../service/clock';
import { AppError } from '../service/errors';
import { loadCtx } from '../service/context';
import { parse } from '../service/validate';
import type { Handlers } from './types';

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return Promise.race([p, new Promise<T>((_, reject) => setTimeout(() => reject(new Error(`timed out after ${ms} ms`)), ms))]);
}

async function llmAvailable(): Promise<boolean> {
  try {
    const res = (await withTimeout(listModels(), 4000)) as unknown as { models?: { id?: string; status?: string }[]; data?: { id?: string }[] };
    const models = res.models ?? res.data ?? [];
    return Array.isArray(models) ? models.length > 0 : true;
  } catch (e) {
    console.warn('LLM capability check failed', e);
    return false;
  }
}

async function fedRegReachable(): Promise<boolean> {
  try {
    const res = await withTimeout(fedRegFetch(`https://${FEDREG_HOST}/api/v1/documents.json?per_page=1&fields[]=document_number`), 4000);
    return res.ok;
  } catch (e) {
    console.warn('Federal Register capability check failed', e);
    return false;
  }
}

export const adminHandlers: Handlers<'getCapabilities' | 'getSettings' | 'saveSettings' | 'listProjects' | 'seedDemo' | 'resetDemo'> = {
  async getCapabilities() {
    const [llm, fedReg, settings, seeded, daily, claims] = await Promise.all([llmAvailable(), fedRegReachable(), getSettings(), getSetting<{ at: string }>('demoSeeded'), getSetting<DailyRunSummary>(DAILY_RUN_KEY), listTaskClaims()]);
    return {
      llmAvailable: llm,
      fedRegReachable: fedReg,
      // The validator module ships with the app; an admin still has to add it to a workflow (see HANDOFF.md §9).
      validatorInstalled: true,
      demoSeeded: seeded !== null,
      complianceProjectKey: settings.complianceProjectKey,
      lastDailyRun: daily,
      complianceTaskKeys: taskKeyMap(claims),
    };
  },

  async getSettings() {
    return getSettings();
  },

  async saveSettings(payload) {
    const p = parse(
      z.object({
        complianceProjectKey: z.string().trim().toUpperCase().regex(/^[A-Z][A-Z0-9_]{1,9}$/, 'must be a Jira project key like FLT').nullable().optional(),
        autoApproveVerified: z.boolean().optional(),
        dueSoonHours: z.number().min(0).max(200).optional(),
        dueSoonDays: z.number().int().min(0).max(365).optional(),
        nextAnnualMonths: z.number().int().min(1).max(24).optional(),
      }).strict(),
      payload,
    );
    return saveSettings(p);
  },

  async listProjects() {
    const res = await api.asUser().requestJira(route`/rest/api/3/project/search?maxResults=100&orderBy=name`);
    if (!res.ok) throw new AppError('UNAVAILABLE', `Jira returned HTTP ${res.status} when listing projects`);
    const body = (await res.json()) as { values?: { key: string; name: string; style?: string }[] };
    return (body.values ?? []).map((p) => ({ key: p.key, name: p.name, companyManaged: p.style === 'classic' }));
  },

  /** Idempotent: removes any previous demo data first. Never touches non-demo data. */
  async seedDemo(_payload, caller) {
    const ctx = await loadCtx();
    const d = buildDemoData(today());
    const clash = ctx.s.aircraft.find((a) => !a.isDemo && d.aircraft.some((x) => x.registration === a.registration));
    if (clash) throw new AppError('CONFLICT', `An aircraft ${clash.registration} already exists outside the demo; rename it before seeding.`);
    const same = (a: string, b: string) => a.toUpperCase() === b.toUpperCase();
    const partClash = ctx.s.components.find((c) => !c.isDemo && d.components.some((x) => same(x.make, c.make) && same(x.model, c.model) && same(x.serial, c.serial)));
    if (partClash) throw new AppError('CONFLICT', `A ${partClash.make} ${partClash.model} serial ${partClash.serial} already exists outside the demo.`);

    await deleteDemoData();
    for (const a of d.aircraft) await insertAircraft(a);
    for (const c of d.components) await insertComponent(c);
    for (const e of d.events) await insertEvent(e);
    await insertFlights(d.flights);
    for (const doc of d.docs) {
      // If the team already imported this AD for real, keep theirs untouched and store the demo copy unlinked.
      const taken = ctx.s.docs.some((x) => !x.isDemo && x.frDocumentNumber === doc.frDocumentNumber);
      await insertAdDocument({ ...doc, frDocumentNumber: taken ? null : doc.frDocumentNumber });
    }
    for (const r of d.rules) {
      const adText = d.docs.find((x) => x.id === r.adId)!.rawText;
      const ack = r.coverageAcknowledgement;
      const acks = ack ? Object.fromEntries(ack.keys.map((k) => [k, { note: ack.note, by: null, at: today() }])) : {};
      await insertRule({ id: r.id, adId: r.adId, status: 'approved', ruleJson: r.rule, verificationJson: verifyRule(r.rule, adText, undefined, acks), approvedBy: caller.accountId, isDemo: true });
    }
    for (const c of d.compliance) await insertCompliance(c);
    for (const x of d.decisions) await upsertDecision({ ...x, decidedAt: '' });
    await putSetting('demoSeeded', { at: today(), by: caller.accountId });
    return { aircraft: d.aircraft.length, components: d.components.length, rules: d.rules.length };
  },

  async resetDemo() {
    return { removed: await deleteDemoData() };
  },
};
