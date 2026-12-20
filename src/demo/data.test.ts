/**
 * The demo story, checked end to end with the real engine and the seeded data (no Forge needed).
 * If this passes, the Dev Console demo flow (Seed → Preview → Install → Check dispatch 7 h) blocks.
 */
import { describe, expect, it } from 'vitest';
import { checkDispatch, evaluateAircraft, previewInstall, simulateInstall } from '../../packages/engine/src';
import type { Snapshot } from '../db/repo';
import { engineSettings, toEngineFleet } from '../service/fleet';
import { DEFAULT_APP_SETTINGS } from '../service/defaults';
import { buildDemoData, DEMO } from './data';

const TODAY = '2026-12-21';
const settings = engineSettings(DEFAULT_APP_SETTINGS);

function demoFleet() {
  const d = buildDemoData(TODAY);
  const s: Snapshot = {
    aircraft: d.aircraft,
    components: d.components,
    events: d.events,
    flights: d.flights.map((f, i) => ({ ...f, id: `f${i}` })),
    compliance: d.compliance,
    decisions: d.decisions.map((x) => ({ ...x, decidedAt: TODAY })),
    rules: d.rules.map((r) => ({ id: r.id, adId: r.adId, status: 'approved', ruleJson: r.rule, rule: r.rule, verificationJson: null, error: null, approvedBy: null, approvedAt: null, updatedAt: TODAY, isDemo: true })),
    docs: d.docs,
  };
  return toEngineFleet(s);
}

describe('demo seed story', () => {
  it('starts with N734AW and N218AW ok, and N561AW grounded by a records gap', () => {
    const f = demoFleet();
    expect(evaluateAircraft(f, DEMO.aircraft.N734AW, TODAY, settings).status).toBe('ok');
    expect(evaluateAircraft(f, DEMO.aircraft.N218AW, TODAY, settings).status).toBe('ok');
    const n561 = evaluateAircraft(f, DEMO.aircraft.N561AW, TODAY, settings);
    expect(n561.status).toBe('grounded');
    expect(n561.worstObligation!.reason).toMatch(/^AD 2010-04-05 \(n\): records gap: enter last inspection to clear\. .*first inspection was due at 1,500 h \(part has 2,5\d\d\.\d h\)\.$/);
    expect(n561.obligations.filter((o) => o.status === 'unknown').length).toBeGreaterThan(0); // engine: needs review
  });

  it('N561AW stays blocked by the records gap, even for a short flight', () => {
    const v = checkDispatch(demoFleet(), DEMO.aircraft.N561AW, 0.5, TODAY, TODAY, settings);
    expect(v.allowed).toBe(false);
    expect(v.reasons[0]).toMatchObject({ severity: 'block', message: 'Propeller 803377: AD 2010-04-05 (n) is overdue (records gap: enter last inspection to clear).' });
    expect(v.needsReviewCount).toBe(3);
    expect([v.maxDispatchHours, v.blockedAtAnyHours]).toEqual([null, true]);
  });

  it('the spare propeller has exactly 6.0 h left on AD 2010-04-05', () => {
    const p = previewInstall(demoFleet(), DEMO.props.SPARE, DEMO.aircraft.N734AW, TODAY, TODAY, settings, DEMO.props.N734AW);
    expect(p.broughtObligations).toEqual([expect.objectContaining({ adNumber: '2010-04-05', remainingHours: 6, status: 'due_soon', recurring: true, intervalHours: 750 })]);
    expect(p.recordsGaps).toEqual([]);
    expect([p.statusBefore, p.statusAfter]).toEqual(['ok', 'attention']);
  });

  it('after the swap, a 7 h booking on N734AW is blocked by 1.0 h', () => {
    const f = simulateInstall(demoFleet(), DEMO.props.SPARE, DEMO.aircraft.N734AW, TODAY, DEMO.props.N734AW);
    const v = checkDispatch(f, DEMO.aircraft.N734AW, 7, TODAY, TODAY, settings);
    expect(v.allowed).toBe(false);
    expect(v.reasons[0]!.message).toBe('Propeller 776120: AD 2010-04-05 (n) interval would be exceeded by 1.0 h on this flight.');
    expect(checkDispatch(f, DEMO.aircraft.N734AW, 5, TODAY, TODAY, settings).allowed).toBe(true);
    expect([v.maxDispatchHours, v.blockedAtAnyHours]).toEqual([6, false]);
  });

  it('flies 0.5–2.5 h/day, deterministically', () => {
    const a = buildDemoData(TODAY).flights;
    expect(a).toEqual(buildDemoData(TODAY).flights);
    expect(Math.min(...a.map((x) => x.hours))).toBeGreaterThanOrEqual(0.5);
    expect(Math.max(...a.map((x) => x.hours))).toBeLessThanOrEqual(2.5);
  });
});
