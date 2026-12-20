/** Component, install/remove, compliance and applicability resolvers. */
import { z } from 'zod';
import { componentHoursAt, eventsFor, installationAt, previewInstall as enginePreview } from '../../packages/engine/src';
import { insertCompliance, insertComponent, insertEvent, upsertDecision } from '../db/repo';
import { AppError } from '../service/errors';
import { aircraftDetail, aircraftRec, componentDetail, componentRec, componentSummary, loadCtx, ruleRec, type Ctx } from '../service/context';
import { componentKind, hours, id, isoDate, parse } from '../service/validate';
import type { Handlers } from './types';

const text = (max: number) => z.string().trim().min(1).max(max);

function assertNotFuture(ctx: Ctx, date: string) {
  if (date > ctx.asOf) throw new AppError('VALIDATION', `date ${date} is in the future (today is ${ctx.asOf})`);
}

/** Install/remove events must not be back-dated before the part's latest event. */
function assertAfterLastEvent(ctx: Ctx, componentId: string, date: string) {
  const evs = eventsFor(ctx.fleet, componentId);
  const last = evs[evs.length - 1];
  if (last && date < last.date) throw new AppError('VALIDATION', `date ${date} is before this part's last install/remove event (${last.date})`);
}

export const componentHandlers: Handlers<
  'listComponents' | 'getComponent' | 'createComponent' | 'previewInstall' | 'installComponent' | 'removeComponent' | 'recordCompliance' | 'setApplicability'
> = {
  async listComponents(payload) {
    const p = parse(z.object({ location: z.enum(['spare', 'installed', 'all']).optional(), kind: componentKind.optional() }), payload);
    const ctx = await loadCtx();
    return ctx.s.components
      .filter((c) => !p.kind || c.kind === p.kind)
      .map((c) => componentSummary(ctx, c.id))
      .filter((c) => !p.location || p.location === 'all' || (p.location === 'spare') === (c.location === 'spare'));
  },

  async getComponent(payload) {
    const p = parse(z.object({ id }), payload);
    return componentDetail(await loadCtx(), p.id);
  },

  async createComponent(payload) {
    const p = parse(
      z.object({
        kind: componentKind, make: text(64), model: text(64), serial: text(64), totalHours: hours, asOfDate: isoDate,
        installOnAircraftId: id.optional(), __devDemo: z.boolean().optional(),
      }),
      payload,
    );
    const ctx = await loadCtx();
    assertNotFuture(ctx, p.asOfDate);
    const same = (a: string, b: string) => a.toUpperCase() === b.toUpperCase();
    if (ctx.s.components.some((c) => same(c.make, p.make) && same(c.model, p.model) && same(c.serial, p.serial))) {
      throw new AppError('CONFLICT', `${p.make} ${p.model} serial ${p.serial} already exists`);
    }
    const target = p.installOnAircraftId ? aircraftRec(ctx, p.installOnAircraftId) : null;
    const isDemo = p.__devDemo ?? target?.isDemo ?? false;
    const totalHours = Math.round(p.totalHours * 10) / 10;
    const newId = await insertComponent({ kind: p.kind, make: p.make, model: p.model, serial: p.serial, hoursAtBaseline: totalHours, baselineDate: p.asOfDate, isDemo });
    if (target) {
      await insertEvent({ componentId: newId, aircraftId: target.id, type: 'install', date: p.asOfDate, componentHours: totalHours, note: 'Installed when added to Airworthy', isDemo });
    }
    return componentSummary(await loadCtx(), newId);
  },

  async previewInstall(payload) {
    const p = parse(z.object({ componentId: id, aircraftId: id, date: isoDate.optional(), replaceComponentId: id.optional() }), payload);
    const ctx = await loadCtx();
    componentRec(ctx, p.componentId);
    aircraftRec(ctx, p.aircraftId);
    if (p.replaceComponentId) componentRec(ctx, p.replaceComponentId);
    const pv = enginePreview(ctx.fleet, p.componentId, p.aircraftId, p.date ?? ctx.asOf, ctx.asOf, ctx.engine, p.replaceComponentId);
    const { componentId, ...rest } = pv;
    return { component: componentSummary(ctx, componentId), ...rest };
  },

  async installComponent(payload) {
    const p = parse(z.object({ componentId: id, aircraftId: id, date: isoDate, componentHours: hours.optional(), replaceComponentId: id.optional() }), payload);
    const ctx = await loadCtx();
    const c = componentRec(ctx, p.componentId);
    const a = aircraftRec(ctx, p.aircraftId);
    assertNotFuture(ctx, p.date);
    assertAfterLastEvent(ctx, c.id, p.date);
    const current = installationAt(ctx.fleet, c.id, p.date);
    if (current?.aircraftId === a.id) throw new AppError('CONFLICT', `${c.serial} is already installed on ${a.registration}`);

    if (p.replaceComponentId) {
      const r = componentRec(ctx, p.replaceComponentId);
      if (installationAt(ctx.fleet, r.id, p.date)?.aircraftId !== a.id) throw new AppError('CONFLICT', `${r.serial} is not installed on ${a.registration}`);
      assertAfterLastEvent(ctx, r.id, p.date);
      await insertEvent({ componentId: r.id, aircraftId: a.id, type: 'remove', date: p.date, componentHours: componentHoursAt(ctx.fleet, r.id, p.date), note: `Replaced by ${c.serial}`, isDemo: r.isDemo });
    }
    const componentHours = p.componentHours ?? componentHoursAt(ctx.fleet, c.id, p.date);
    if (current) {
      await insertEvent({ componentId: c.id, aircraftId: current.aircraftId, type: 'remove', date: p.date, componentHours, note: `Moved to ${a.registration}`, isDemo: c.isDemo });
    }
    await insertEvent({ componentId: c.id, aircraftId: a.id, type: 'install', date: p.date, componentHours, note: null, isDemo: c.isDemo });
    return aircraftDetail(await loadCtx(), a.id);
  },

  async removeComponent(payload) {
    const p = parse(z.object({ componentId: id, date: isoDate, componentHours: hours.optional() }), payload);
    const ctx = await loadCtx();
    const c = componentRec(ctx, p.componentId);
    assertNotFuture(ctx, p.date);
    assertAfterLastEvent(ctx, c.id, p.date);
    const current = installationAt(ctx.fleet, c.id, p.date);
    if (!current) throw new AppError('CONFLICT', `${c.serial} is not installed on any aircraft`);
    await insertEvent({ componentId: c.id, aircraftId: current.aircraftId, type: 'remove', date: p.date, componentHours: p.componentHours ?? componentHoursAt(ctx.fleet, c.id, p.date), note: null, isDemo: c.isDemo });
    return componentDetail(await loadCtx(), c.id);
  },

  async recordCompliance(payload) {
    const p = parse(
      z.object({ componentId: id, ruleId: id, actionId: text(64), date: isoDate, componentHours: hours.optional(), method: z.string().trim().max(255).optional(), terminating: z.boolean().optional() }),
      payload,
    );
    const ctx = await loadCtx();
    const c = componentRec(ctx, p.componentId);
    const r = ruleRec(ctx, p.ruleId);
    if (!r.rule) throw new AppError('VALIDATION', 'This AD has no usable rule yet; review it first');
    if (!r.rule.actions.some((x) => x.id === p.actionId)) {
      throw new AppError('VALIDATION', `AD ${r.rule.adNumber.value} has no action "${p.actionId}" (actions: ${r.rule.actions.map((x) => x.id).join(', ')})`);
    }
    assertNotFuture(ctx, p.date);
    await insertCompliance({
      componentId: c.id, ruleId: r.id, actionId: p.actionId, date: p.date,
      componentHours: p.componentHours ?? componentHoursAt(ctx.fleet, c.id, p.date),
      aircraftId: installationAt(ctx.fleet, c.id, p.date)?.aircraftId ?? null,
      method: p.method || null, jiraIssueKey: null, terminating: p.terminating ?? false, isDemo: c.isDemo,
    });
    return componentDetail(await loadCtx(), c.id);
  },

  async setApplicability(payload, caller) {
    const p = parse(z.object({ componentId: id, ruleId: id, actionId: text(64).optional(), applies: z.boolean(), note: z.string().trim().max(512).optional() }), payload);
    const ctx = await loadCtx();
    const c = componentRec(ctx, p.componentId);
    const r = ruleRec(ctx, p.ruleId);
    if (p.actionId && r.rule && !r.rule.actions.some((x) => x.id === p.actionId)) throw new AppError('VALIDATION', `This AD has no action "${p.actionId}"`);
    await upsertDecision({ componentId: c.id, ruleId: r.id, actionId: p.actionId ?? null, applies: p.applies, note: p.note || null, decidedBy: caller.accountId, decidedAt: '', isDemo: c.isDemo });
    return componentDetail(await loadCtx(), c.id);
  },
};
