import { describe, expect, it } from 'vitest';
import { checkDispatch, simulateInstall } from '../../packages/engine/src';
import { DEMO } from '../demo/data';
import { demoCtx } from '../test/demoCtx';
import { parseBookingLabels } from './labels';
import { validateTransition, type ValidatorDeps } from './validator';

const TODAY = '2026-12-21';

/** The real engine on the demo fleet after the swap scene (spare prop 776120 on N734AW: 6.0 h left). */
function deps(stored: string[] = [], opts: { failRead?: boolean; failVerdict?: boolean } = {}): ValidatorDeps & { reads: number } {
  const ctx = demoCtx(TODAY);
  const fleet = simulateInstall(ctx.fleet, DEMO.props.SPARE, DEMO.aircraft.N734AW, TODAY, DEMO.props.N734AW);
  const d = {
    reads: 0,
    async readLabels() { d.reads++; if (opts.failRead) throw new Error('Jira returned HTTP 503'); return stored; },
    async verdict(labels: string[]) {
      if (opts.failVerdict) throw new Error('database unavailable');
      const { registration, plannedHours } = parseBookingLabels(labels);
      const ac = ctx.s.aircraft.find((a) => a.registration === registration)!;
      return { ...checkDispatch(fleet, ac.id, plannedHours ?? 0, TODAY, TODAY, ctx.engine), aircraftRegistration: registration, plannedHours };
    },
  };
  return d;
}

describe('workflow validator', () => {
  it('blocks a labelled booking that would exceed the AD interval, with the reason', async () => {
    const r = await validateTransition({ issue: { key: 'FLT-1' } }, deps(['aw-aircraft-N734AW', 'aw-hours-7']));
    expect(r.result).toBe(false);
    expect(r.errorMessage).toMatch(/^Airworthy: N734AW is not airworthy for a 7 h flight\. Propeller 776120: AD 2010-04-05 \(n\) interval would be exceeded by 1\.0 h on this flight\./);
  });

  it('reads aw-hours-7h as 7 h: blocked (the fresh-site AWD-5 case)', async () => {
    const r = await validateTransition({ issue: { key: 'AWD-5' } }, deps(['aw-aircraft-N734AW', 'aw-hours-7h']));
    expect(r.result).toBe(false);
    expect(r.errorMessage).toMatch(/^Airworthy: N734AW is not airworthy for a 7 h flight\. Propeller 776120: AD 2010-04-05 \(n\) interval would be exceeded by 1\.0 h/);
    expect(await validateTransition({ issue: { key: 'AWD-5' } }, deps(['aw-aircraft-N734AW', 'aw-hours-5h']))).toEqual({ result: true });
  });

  it('an unreadable aw-hours- label blocks before any check, never runs as 0 h', async () => {
    const d = deps(['aw-aircraft-N734AW', 'aw-hours-7hrs']);
    const noCheck = { ...d, verdict: async () => { throw new Error('must not be called'); } };
    expect(await validateTransition({ issue: { key: 'AWD-5' } }, noCheck)).toEqual({
      result: false, errorMessage: "Airworthy: couldn't read planned hours from label 'aw-hours-7hrs': use e.g. aw-hours-7",
    });
    expect((await validateTransition({ issue: { key: 'AWD-5' }, modifiedFields: { labels: ['aw-aircraft-N734AW', 'aw-hours-seven'] } }, noCheck)).errorMessage).toBe(
      "Airworthy: couldn't read planned hours from label 'aw-hours-seven': use e.g. aw-hours-7",
    );
  });

  it('passes the same aircraft for 5 h', async () => {
    expect(await validateTransition({ issue: { key: 'FLT-1' } }, deps(['aw-aircraft-N734AW', 'aw-hours-5']))).toEqual({ result: true });
  });

  it('passes an unlabelled issue without checking anything', async () => {
    const d = deps(['customer-vip']);
    expect(await validateTransition({ issue: { key: 'OPS-9' } }, { ...d, verdict: async () => { throw new Error('must not be called'); } })).toEqual({ result: true });
  });

  it('passes an aircraft Airworthy does not know', async () => {
    const d = deps(['aw-aircraft-N999ZZ']);
    expect(await validateTransition({ issue: { key: 'OPS-9' } }, { ...d, verdict: async (l) => ({ allowed: true, reasons: [], needsReviewCount: 0, maxDispatchHours: null, blockedAtAnyHours: false, checkedAt: TODAY, aircraftRegistration: parseBookingLabels(l).registration, plannedHours: null }) })).toEqual({ result: true });
  });

  it('uses labels changed on the transition screen instead of the stored ones', async () => {
    const d = deps(['aw-aircraft-N734AW', 'aw-hours-5']);
    const r = await validateTransition({ issue: { key: 'FLT-1' }, modifiedFields: { labels: ['aw-aircraft-N734AW', 'aw-hours-7'] } }, d);
    expect(r.result).toBe(false);
    expect(d.reads).toBe(0);
    // Labels cleared on the screen (null) → unlabelled → pass.
    expect(await validateTransition({ issue: { key: 'FLT-1' }, modifiedFields: { labels: null } }, d)).toEqual({ result: true });
  });

  it('blocks N561AW at any hours (records gap)', async () => {
    const r = await validateTransition({ issue: { key: 'FLT-2' } }, deps(['aw-aircraft-N561AW', 'aw-hours-0.5']));
    expect(r.result).toBe(false);
    expect(r.errorMessage).toMatch(/records gap/);
  });

  it('several aircraft labels → blocked before any check (the AWD-7 case), from stored or transition-screen labels', async () => {
    const d = deps(['aw-aircraft-N734AW', 'aw-hours-5', 'aw-aircraft-N561AW']);
    const noCheck = { ...d, verdict: async () => { throw new Error('must not be called'); } };
    expect(await validateTransition({ issue: { key: 'AWD-7' } }, noCheck)).toEqual({ result: false, errorMessage: 'Airworthy: Booking has several aircraft labels (N734AW, N561AW): keep one.' });
    expect(await validateTransition({ issue: { key: 'AWD-7' }, modifiedFields: { labels: ['aw-aircraft-N561AW', 'aw-aircraft-N734AW'] } }, noCheck)).toEqual({ result: false, errorMessage: 'Airworthy: Booking has several aircraft labels (N561AW, N734AW): keep one.' });
  });

  it('several hours labels → blocked, even without an aircraft label', async () => {
    const d = deps();
    const noCheck = { ...d, verdict: async () => { throw new Error('must not be called'); } };
    expect(await validateTransition({ issue: { key: 'AWD-8' }, modifiedFields: { labels: ['aw-aircraft-N734AW', 'aw-hours-5', 'aw-hours-7'] } }, noCheck)).toEqual({ result: false, errorMessage: 'Airworthy: Booking has several planned-hours labels (5 h, 7 h): keep one.' });
    expect((await validateTransition({ issue: { key: 'AWD-8' }, modifiedFields: { labels: ['aw-hours-5', 'aw-hours-7'] } }, noCheck)).result).toBe(false);
  });

  it('one label written twice in different case still checks normally', async () => {
    expect(await validateTransition({ issue: { key: 'AWD-9' } }, deps(['aw-aircraft-N734AW', 'aw-aircraft-n734aw', 'aw-hours-5']))).toEqual({ result: true });
  });

  it('a labelled booking it cannot check is blocked with "could not check", never passed silently', async () => {
    expect((await validateTransition({ issue: { key: 'FLT-3' } }, deps(['aw-aircraft-N734AW'], { failVerdict: true }))).errorMessage).toMatch(/^Airworthy could not check N734AW \(database unavailable\)/);
    expect((await validateTransition({ issue: { key: 'FLT-3' } }, deps([], { failRead: true }))).errorMessage).toMatch(/could not read the labels of FLT-3 \(Jira returned HTTP 503\)/);
  });
});
