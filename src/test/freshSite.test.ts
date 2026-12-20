/**
 * A brand-new site: no aircraft, parts, rules, settings, task claims or daily state. Everything must work and say
 * what to do next, with no dependence on the dev site's ids, project key or issue keys.
 */
import { describe, expect, it } from 'vitest';
import { checkDispatch, evaluateAircraft } from '../../packages/engine/src';
import type { Snapshot } from '../db/repo';
import { readVerification } from '../extract/coverage';
import { parseBookingLabels } from '../jira/labels';
import { planTasks, syncTasks, taskKeyMap, type JiraTaskApi } from '../jira/tasks';
import { validateTransition } from '../jira/validator';
import type { Ctx } from '../service/context';
import { DEFAULT_APP_SETTINGS } from '../service/defaults';
import { engineSettings, toEngineFleet } from '../service/fleet';
import { runDaily } from '../triggers/daily';
import { buildDemoData } from '../demo/data';

const TODAY = '2026-12-21';
const empty: Snapshot = { aircraft: [], components: [], events: [], flights: [], compliance: [], decisions: [], rules: [], docs: [] };
const ctx = (settings = DEFAULT_APP_SETTINGS): Ctx => ({ s: empty, fleet: toEngineFleet(empty), settings, engine: engineSettings(settings), asOf: TODAY });
const jiraMustNotBeCalled: JiraTaskApi = {
  createMeta: async () => { throw new Error('Jira must not be called'); },
  createIssue: async () => { throw new Error('Jira must not be called'); },
};
const store = { claim: async () => true, setKey: async () => undefined, release: async () => undefined };

describe('fresh site (no data)', () => {
  it('default settings: no compliance project, so the task sync explains what to do and calls nothing', async () => {
    expect(DEFAULT_APP_SETTINGS.complianceProjectKey).toBeNull();
    const r = await syncTasks(ctx(), [], jiraMustNotBeCalled, store, { budgetMs: 1000 });
    expect(r).toEqual({ projectKey: null, created: [], alreadyTracked: 0, failed: [], remaining: 0, skippedReason: 'No compliance project is set. Choose one in Settings to create Jira tasks.' });
  });

  it('a project set but no fleet: nothing to create, and Jira is not called', async () => {
    const r = await syncTasks(ctx({ ...DEFAULT_APP_SETTINGS, complianceProjectKey: 'OPS' }), [], jiraMustNotBeCalled, store, { budgetMs: 1000 });
    expect(r).toMatchObject({ projectKey: 'OPS', created: [], remaining: 0, skippedReason: null });
    expect(planTasks(ctx(), []).todo).toEqual([]);
    expect(taskKeyMap([])).toEqual({});
  });

  it('the daily trigger on an empty fleet: no searches, state saved', async () => {
    let searched = 0;
    let saved: unknown = null;
    const s = await runDaily({
      today: TODAY, makes: async () => [], importedNumbers: async () => new Set(), search: async () => { searched++; return []; },
      importFr: async () => undefined, syncTasks: async () => ({ projectKey: null, created: [], alreadyTracked: 0, failed: [], remaining: 0, skippedReason: 'No compliance project is set. Choose one in Settings to create Jira tasks.' }),
      getState: async () => null, putState: async (st) => { saved = st; },
    });
    expect(searched).toBe(0);
    expect(s).toMatchObject({ makes: [], imported: [], deferred: 0, errors: [] });
    expect(saved).toEqual({ since: TODAY });
  });

  it('a booking for an aircraft Airworthy does not have yet passes the validator (unrelated workflows never break)', async () => {
    const r = await validateTransition({ issue: { key: 'OPS-1' }, modifiedFields: { labels: ['aw-aircraft-N734AW', 'aw-hours-7'] } }, {
      readLabels: async () => [],
      verdict: async (labels) => ({ allowed: true, reasons: [], needsReviewCount: 0, maxDispatchHours: null, blockedAtAnyHours: false, checkedAt: TODAY, aircraftRegistration: parseBookingLabels(labels).registration, plannedHours: 7 }),
    });
    expect(r).toEqual({ result: true });
  });

  it('a rule row with no verification yet reads as empty', () => {
    expect(readVerification(null)).toEqual({ fields: [], coverage: null, acknowledgements: {} });
  });

  it('a judge-created aircraft with no parts is ok and dispatchable', () => {
    const s: Snapshot = { ...empty, aircraft: [{ id: 'a1', registration: 'N100XX', make: null, model: null, serial: null, isDemo: false }] };
    const f = toEngineFleet(s);
    expect(evaluateAircraft(f, 'a1', TODAY, engineSettings(DEFAULT_APP_SETTINGS)).status).toBe('ok');
    expect(checkDispatch(f, 'a1', 3, TODAY, TODAY, engineSettings(DEFAULT_APP_SETTINGS)).allowed).toBe(true);
  });

  it('the demo seed is self-contained: dates relative to the install day, its own ids, real AD text bundled', () => {
    const d = buildDemoData('2027-03-15');
    expect(d.flights.every((f) => f.date <= '2027-03-15' && f.date >= '2027-02-13')).toBe(true);
    expect(d.docs.every((x) => x.rawText.length > 1000)).toBe(true);
    expect(JSON.stringify(d)).not.toMatch(/AWD|one-atlas|atlassian\.net/);
  });
});
