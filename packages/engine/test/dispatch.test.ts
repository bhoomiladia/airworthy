// Required test 8: dispatch blocked because planned hours exceed what remains.
import { describe, expect, it } from 'vitest';
import { checkDispatch } from '../src/dispatch';
import { simulateInstall } from '../src/inheritance';
import { action, applies, g, rule, settings } from './helpers';
import { ASOF, propellerScenario } from './scenario';

/** N218AW with spare CH9401 installed: 6.0 h left on the recurring prop AD. */
const fleet = () => simulateInstall(propellerScenario(), 'spare-94', 'n218', ASOF);

describe('checkDispatch', () => {
  it('blocks a 7.2 h flight when 6.0 h remain, with a reason ready for Jira', () => {
    const v = checkDispatch(fleet(), 'n218', 7.2, ASOF, ASOF, settings);
    expect(v.allowed).toBe(false);
    expect(v.checkedAt).toBe(ASOF);
    expect(v.reasons[0]).toEqual({
      severity: 'block',
      message: 'Propeller CH9401: AD 2099-03-01 (i) interval would be exceeded by 1.2 h on this flight.',
      obligationId: 'spare-94:prop-ad:i',
      componentId: 'spare-94',
      ruleId: 'prop-ad',
      marginHoursAfterFlight: -1.2,
    });
  });

  it('allows a 4.0 h flight but warns that only 2.0 h will be left', () => {
    const v = checkDispatch(fleet(), 'n218', 4, ASOF, ASOF, settings);
    expect(v.allowed).toBe(true);
    expect(v.reasons).toEqual([expect.objectContaining({ severity: 'warn', message: 'Propeller CH9401: AD 2099-03-01 (i): 2.0 h left after this flight.', marginHoursAfterFlight: 2 })]);
  });

  it('allows a flight exactly to the limit', () => {
    expect(checkDispatch(fleet(), 'n218', 6, ASOF, ASOF, settings).allowed).toBe(true);
  });

  it('allows an aircraft with nothing due, with no reasons', () => {
    expect(checkDispatch(propellerScenario(), 'n218', 3, ASOF, ASOF, settings)).toEqual({ allowed: true, reasons: [], needsReviewCount: 0, maxDispatchHours: null, blockedAtAnyHours: false, checkedAt: ASOF });
  });

  it('blocks when the calendar limit falls before the flight date', () => {
    const f = fleet();
    f.rules.push({ id: 'cal', status: 'approved', rule: rule('2099-04-01', '2026-06-01', [applies('propeller', 'HARTZELL', ['*'])], [action('f', [{ kind: 'daysAfterEffective', days: 40 }])]) });
    const v = checkDispatch(f, 'n218', 1, '2026-07-15', ASOF, settings);
    expect(v.allowed).toBe(false);
    expect(v.reasons.map((r) => r.message)).toContain('Propeller CH9401: AD 2099-04-01 (f) is due by 2026-07-11, before the flight date 2026-07-15.');
  });

  it('blocks an overdue obligation regardless of planned hours', () => {
    const f = fleet();
    f.rules.push({ id: 'bff', status: 'approved', rule: rule('2099-05-01', '2026-06-01', [applies('propeller', 'HARTZELL', ['*'])], [action('g', [{ kind: 'beforeFurtherFlight' }])]) });
    const v = checkDispatch(f, 'n218', 0, ASOF, ASOF, settings);
    expect(v.allowed).toBe(false);
    expect(v.reasons[0]!.message).toBe('Propeller CH9401: AD 2099-05-01 (g) is overdue (required before further flight).');
  });

  it('lists obligations that need review as warnings with a count, and still allows the flight', () => {
    const f = fleet();
    f.rules.push({ id: 'cond', status: 'approved', rule: rule('2099-06-02', '2026-06-01', [applies('propeller', 'HARTZELL', ['*'], { conditionsNote: g('Only hubs with lubrication holes.') })], [action('g', [{ kind: 'hoursAfterEffective', hours: 1 }])]) });
    const v = checkDispatch(f, 'n218', 1, ASOF, ASOF, settings);
    expect(v.allowed).toBe(true);
    expect(v.needsReviewCount).toBe(1);
    expect(v.reasons.map((r) => r.message)).toContain('Propeller CH9401: Needs review — AD 2099-06-02 (g): may apply — Only hubs with lubrication holes. Confirm applicability.');
  });

  it('honours "whichever occurs later": hours exceeded alone does not block', () => {
    const f = fleet();
    f.rules.push({ id: 'later', status: 'approved', rule: rule('2099-07-01', '2026-06-01', [applies('propeller', 'HARTZELL', ['*'])], [action('g', [{ kind: 'hoursAfterEffective', hours: 2 }, { kind: 'monthsAfterEffective', months: 6 }], 'later')]) });
    const v = checkDispatch(f, 'n218', 5, ASOF, ASOF, settings);
    expect(v.reasons.filter((r) => r.ruleId === 'later' && r.severity === 'block')).toEqual([]);
    expect(checkDispatch(f, 'n218', 5, '2026-12-02', ASOF, settings).reasons.some((r) => r.ruleId === 'later' && r.severity === 'block')).toBe(true);
  });

  it('rejects invalid planned hours', () => {
    expect(() => checkDispatch(fleet(), 'n218', -1, ASOF, ASOF, settings)).toThrow(/plannedHours/);
    expect(() => checkDispatch(fleet(), 'n218', Number.NaN, ASOF, ASOF, settings)).toThrow(/plannedHours/);
  });

  it('blocks a records gap: confirmed applicability, recurring AD, no compliance record', () => {
    const f = simulateInstall(propellerScenario(), 'spare-gap', 'n218', ASOF);
    const v = checkDispatch(f, 'n218', 0.5, ASOF, ASOF, settings);
    expect(v.allowed).toBe(false);
    expect(v.reasons[0]).toMatchObject({ severity: 'block', message: 'Propeller CH9402: AD 2099-03-01 (i) is overdue (records gap: enter last inspection to clear).', ruleId: 'prop-ad' });
  });

  it('never blocks on an event deadline: it needs review', () => {
    const f = fleet();
    f.rules.push({ id: 'ovh', status: 'approved', rule: rule('2099-07-02', '2026-06-01', [applies('propeller', 'HARTZELL', ['*'])], [action('g4', [{ kind: 'event', event: 'next engine overhaul' }])]) });
    const v = checkDispatch(f, 'n218', 1, ASOF, ASOF, settings);
    expect(v.allowed).toBe(true);
    expect(v.needsReviewCount).toBe(1);
    expect(v.reasons.find((r) => r.ruleId === 'ovh')!.message).toMatch(/^Propeller CH9401: Needs review — AD 2099-07-02 \(g\)\(4\): .*Airworthy cannot date "next engine overhaul"/);
  });

  describe('maxDispatchHours', () => {
    it('is the hours left on the tightest limit, and agrees with allowed on either side of it', () => {
      const f = fleet(); // 6.0 h left
      const v = checkDispatch(f, 'n218', 1, ASOF, ASOF, settings);
      expect([v.maxDispatchHours, v.blockedAtAnyHours]).toEqual([6, false]);
      expect(checkDispatch(f, 'n218', 6, ASOF, ASOF, settings).allowed).toBe(true);
      expect(checkDispatch(f, 'n218', 6.1, ASOF, ASOF, settings).allowed).toBe(false);
      // Same value whatever hours were planned, including when the planned flight itself is blocked.
      expect(checkDispatch(f, 'n218', 7.2, ASOF, ASOF, settings).maxDispatchHours).toBe(6);
    });
    it('for every planned hour from 0 to 10 h, allowed ⇔ planned ≤ maxDispatchHours', () => {
      const f = fleet();
      const max = checkDispatch(f, 'n218', 0, ASOF, ASOF, settings).maxDispatchHours!;
      for (let t = 0; t <= 100; t++) {
        const v = checkDispatch(f, 'n218', t / 10, ASOF, ASOF, settings);
        expect(v.allowed).toBe(t / 10 <= max);
        expect([v.maxDispatchHours, v.blockedAtAnyHours]).toEqual([6, false]); // independent of the planned hours
      }
    });
    it('is null (no sentinel) when no hour limit applies, and the flight is allowed at any planned hours', () => {
      const v = checkDispatch(propellerScenario(), 'n218', 3, ASOF, ASOF, settings);
      expect([v.maxDispatchHours, v.blockedAtAnyHours, v.allowed]).toEqual([null, false, true]);
      expect(checkDispatch(propellerScenario(), 'n218', 500, ASOF, ASOF, settings).allowed).toBe(true);
    });
    it('blockedAtAnyHours (with null hours) for overdue, records gap, or a calendar limit before the flight date', () => {
      const blockedEverywhere = (v: ReturnType<typeof checkDispatch>) => {
        expect([v.allowed, v.blockedAtAnyHours, v.maxDispatchHours]).toEqual([false, true, null]);
      };
      const bff = fleet();
      bff.rules.push({ id: 'bff', status: 'approved', rule: rule('2099-05-01', '2026-06-01', [applies('propeller', 'HARTZELL', ['*'])], [action('g', [{ kind: 'beforeFurtherFlight' }])]) });
      blockedEverywhere(checkDispatch(bff, 'n218', 0, ASOF, ASOF, settings));
      const gap = simulateInstall(propellerScenario(), 'spare-gap', 'n218', ASOF);
      blockedEverywhere(checkDispatch(gap, 'n218', 0, ASOF, ASOF, settings));
      const cal = fleet();
      cal.rules.push({ id: 'cal', status: 'approved', rule: rule('2099-04-01', '2026-06-01', [applies('propeller', 'HARTZELL', ['*'])], [action('f', [{ kind: 'daysAfterEffective', days: 40 }])]) });
      blockedEverywhere(checkDispatch(cal, 'n218', 0, '2026-07-15', ASOF, settings));
      const onDueDate = checkDispatch(cal, 'n218', 0, '2026-07-11', ASOF, settings); // on the due date itself: hours still limit
      expect([onDueDate.maxDispatchHours, onDueDate.blockedAtAnyHours]).toEqual([6, false]);
    });
    it('"whichever later": no hour limit while the date is ahead; after it, the hours left (or null if already over)', () => {
      const later = (hours: number) => {
        const f = propellerScenario(); // Sensenich K1234 on N218AW
        f.rules.push({ id: 'later', status: 'approved', rule: rule('2099-07-01', '2026-06-01', [applies('propeller', 'SENSENICH', ['*'])], [action('g', [{ kind: 'hoursAfterEffective', hours }, { kind: 'monthsAfterEffective', months: 6 }], 'later')]) });
        return f;
      };
      // 43.5 h flown after the end of 2026-06-01 (06-02 … 06-30: 29 days × 1.5 h), so 50 h leaves 6.5 h.
      expect(checkDispatch(later(100), 'n218', 0, ASOF, ASOF, settings).maxDispatchHours).toBeNull();
      expect(checkDispatch(later(50), 'n218', 0, '2026-12-02', ASOF, settings).maxDispatchHours).toBe(6.5);
      const over = checkDispatch(later(2), 'n218', 0, '2026-12-02', ASOF, settings);
      expect([over.allowed, over.maxDispatchHours, over.blockedAtAnyHours]).toEqual([false, null, true]);
    });
    it('ignores obligations that need review', () => {
      const f = fleet();
      f.rules.push({ id: 'cond', status: 'approved', rule: rule('2099-06-02', '2026-06-01', [applies('propeller', 'HARTZELL', ['*'], { conditionsNote: g('Only hubs with lubrication holes.') })], [action('g', [{ kind: 'hoursAfterEffective', hours: 1 }])]) });
      expect(checkDispatch(f, 'n218', 0, ASOF, ASOF, settings).maxDispatchHours).toBe(6);
    });
  });
});
