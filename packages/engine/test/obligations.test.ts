// Required tests 2–5: whichever-first, whichever-later, repeat after compliance, one-time complied.
import { describe, expect, it } from 'vitest';
import type { Action, Threshold } from '../src/dsl';
import type { FleetState } from '../src/model';
import { evaluateComponent } from '../src/obligations';
import { action, applies, daily, emptyFleet, g, rule, settings } from './helpers';

const EFF = '2026-01-01';

/** One propeller on one aircraft flying `hoursPerDay` from the effective date, with one synthetic rule. */
function setup(a: Action, opts: { hoursPerDay?: number; days?: number; status?: 'approved' | 'needs_review' } = {}): FleetState {
  const f = emptyFleet();
  f.aircraft.push({ id: 'ac', registration: 'N1AW' });
  f.components.push({ id: 'p', kind: 'propeller', make: 'Hartzell', model: 'HC-C2YK-1BF', serial: 'CH100', hoursAtBaseline: 200, baselineDate: EFF });
  f.events.push({ id: 'e1', componentId: 'p', aircraftId: 'ac', type: 'install', date: EFF, componentHours: 200 });
  f.rules.push({ id: 'r', status: opts.status ?? 'approved', rule: rule('2099-02-01', EFF, [applies('propeller', 'HARTZELL', ['()HC-()2Y(K,R)-()'])], [a]) });
  f.flights.push(...daily('ac', '2026-01-02', opts.days ?? 0, opts.hoursPerDay ?? 0));
  return f;
}

const hundredOrTwelve: Threshold[] = [
  { kind: 'hoursAfterEffective', hours: 100 },
  { kind: 'monthsAfterEffective', months: 12 },
];

describe('test 2: "whichever occurs first" (100 h or 12 months)', () => {
  it('hours come first for a busy aircraft', () => {
    const f = setup(action('g', hundredOrTwelve, 'first'), { hoursPerDay: 2, days: 45 }); // 90 h
    const [o] = evaluateComponent(f, 'p', '2026-02-15', settings);
    expect(o).toMatchObject({ dueHours: 300, dueDate: '2027-01-01', remainingHours: 10, status: 'due_soon' });
    expect(o!.forecastDate).toBe('2026-02-20'); // 10 h at 2.0 h/day from 2026-02-15 (30-day mean = 2.0)
    expect(o!.reason).toContain('whichever comes first');
  });
  it('the calendar comes first for an idle aircraft, and is overdue the day after', () => {
    const f = setup(action('g', hundredOrTwelve, 'first'), { hoursPerDay: 0.1, days: 10 });
    expect(evaluateComponent(f, 'p', '2027-01-01', settings)[0]!.status).toBe('due_soon');
    expect(evaluateComponent(f, 'p', '2027-01-02', settings)[0]!.status).toBe('overdue');
  });
  it('going past the hour limit is overdue', () => {
    const f = setup(action('g', hundredOrTwelve, 'first'), { hoursPerDay: 3, days: 40 }); // 120 h
    expect(evaluateComponent(f, 'p', '2026-02-15', settings)[0]).toMatchObject({ status: 'overdue', remainingHours: -20 });
  });
});

describe('test 3: "whichever occurs later"', () => {
  it('stays ok after the hours are used while the date has not passed', () => {
    const f = setup(action('g', hundredOrTwelve, 'later'), { hoursPerDay: 3, days: 40 }); // 120 h, past 100
    const [o] = evaluateComponent(f, 'p', '2026-02-15', settings);
    expect(o).toMatchObject({ remainingHours: -20, dueDate: '2027-01-01', status: 'ok' });
    expect(o!.reason).toContain('whichever comes later');
  });
  it('is overdue only once both limits are passed', () => {
    const f = setup(action('g', hundredOrTwelve, 'later'), { hoursPerDay: 3, days: 40 });
    expect(evaluateComponent(f, 'p', '2027-01-02', settings)[0]!.status).toBe('overdue');
  });
  it('is due soon only when both are close', () => {
    const f = setup(action('g', hundredOrTwelve, 'later'), { hoursPerDay: 3, days: 40 });
    expect(evaluateComponent(f, 'p', '2026-12-25', settings)[0]!.status).toBe('due_soon');
  });
});

describe('test 4: repeating interval after compliance', () => {
  const recurring = action('i', [{ kind: 'hoursAfterEffective', hours: 50 }], 'first', { repeat: g({ hours: 100, logic: 'first' as const }, 'every 100 h') });

  it('next due = last compliance + interval', () => {
    const f = setup(recurring, { hoursPerDay: 2, days: 60 }); // 120 h → 320 h on 2026-03-02
    f.compliance.push({ id: 'c1', componentId: 'p', ruleId: 'r', actionId: 'i', date: '2026-01-20', componentHours: 236, aircraftId: 'ac' });
    const [o] = evaluateComponent(f, 'p', '2026-03-02', settings);
    expect(o).toMatchObject({ recurring: true, intervalHours: 100, dueHours: 336, remainingHours: 16, status: 'ok' });
    expect(o!.lastCompliance).toEqual({ date: '2026-01-20', componentHours: 236, aircraftRegistration: 'N1AW' });
    expect(o!.sourceQuote).toBe('every 100 h');
  });
  it('uses the latest record when there are several', () => {
    const f = setup(recurring, { hoursPerDay: 2, days: 60 });
    f.compliance.push(
      { id: 'c2', componentId: 'p', ruleId: 'r', actionId: 'i', date: '2026-02-20', componentHours: 300, aircraftId: 'ac' },
      { id: 'c1', componentId: 'p', ruleId: 'r', actionId: 'i', date: '2026-01-20', componentHours: 236, aircraftId: null },
    );
    expect(evaluateComponent(f, 'p', '2026-03-02', settings)[0]).toMatchObject({ dueHours: 400, remainingHours: 80 });
  });
  it('a terminating action ends a recurring obligation', () => {
    const f = setup(recurring, { hoursPerDay: 2, days: 60 });
    f.compliance.push({ id: 'c1', componentId: 'p', ruleId: 'r', actionId: 'i', date: '2026-01-20', componentHours: 236, aircraftId: 'ac', terminating: true });
    expect(evaluateComponent(f, 'p', '2026-03-02', settings)[0]!.status).toBe('complied');
  });
  it('a months-based repeat uses calendar months from the last compliance', () => {
    const monthly = action('k', [{ kind: 'monthsAfterEffective', months: 12 }], 'first', { repeat: g({ hours: 50, months: 12, logic: 'first' as const }) });
    const f = setup(monthly, { hoursPerDay: 0.1, days: 30 });
    f.compliance.push({ id: 'c1', componentId: 'p', ruleId: 'r', actionId: 'k', date: '2026-01-15', componentHours: 201, aircraftId: 'ac' });
    expect(evaluateComponent(f, 'p', '2026-02-01', settings)[0]).toMatchObject({ dueDate: '2027-01-15', dueHours: 251, status: 'ok' });
  });
});

describe('test 5: one-time AD complied → complied', () => {
  it('is complied and stays complied', () => {
    const f = setup(action('f', [{ kind: 'daysAfterEffective', days: 30 }]), { hoursPerDay: 1, days: 10 });
    expect(evaluateComponent(f, 'p', '2026-01-10', settings)[0]).toMatchObject({ status: 'ok', dueDate: '2026-01-31', remainingDays: 21 });
    f.compliance.push({ id: 'c1', componentId: 'p', ruleId: 'r', actionId: 'f', date: '2026-01-12', componentHours: 210, aircraftId: 'ac' });
    const [o] = evaluateComponent(f, 'p', '2030-01-01', settings);
    expect(o!.status).toBe('complied');
    expect(o!.reason).toBe('AD 2099-02-01 (f): complied on 2026-01-12 at 210.0 h (one-time action).');
  });
});

describe('other thresholds and unknowns', () => {
  it('before further flight is overdue from the effective date until complied', () => {
    const f = setup(action('g', [{ kind: 'beforeFurtherFlight' }]));
    expect(evaluateComponent(f, 'p', '2025-12-01', settings)[0]!.status).toBe('ok');
    expect(evaluateComponent(f, 'p', '2025-12-25', settings)[0]!.status).toBe('due_soon');
    expect(evaluateComponent(f, 'p', EFF, settings)[0]).toMatchObject({ status: 'overdue', reason: 'AD 2099-02-01 (g): required before further flight.' });
  });
  it('componentTotalHours and calendarDate thresholds', () => {
    const f = setup(action('g', [{ kind: 'componentTotalHours', hours: 250 }, { kind: 'calendarDate', date: '2026-06-30' }]), { hoursPerDay: 1, days: 20 });
    expect(evaluateComponent(f, 'p', '2026-01-21', settings)[0]).toMatchObject({ dueHours: 250, dueDate: '2026-06-30', remainingHours: 30 });
  });
  it('nextAnnual uses the setting and asks for review', () => {
    const f = setup(action('g', [{ kind: 'nextAnnual' }]));
    const [o] = evaluateComponent(f, 'p', EFF, { ...settings, nextAnnualMonths: 12 });
    expect(o!.dueDate).toBe('2027-01-01');
    expect(o!.reason).toContain('approximated as 12 months');
  });
  it('an event threshold ("at the next overhaul") is always unknown, with a reason and no computed date', () => {
    const a = action('g4', [{ kind: 'event', event: 'next engine overhaul' }]);
    a.initial.quote = 'At the next engine overhaul';
    const f = setup(a, { hoursPerDay: 1, days: 10 });
    expect(evaluateComponent(f, 'p', '2026-01-11', settings)[0]).toEqual(expect.objectContaining({
      status: 'unknown', dueHours: null, dueDate: null, forecastDate: null, remainingHours: null, remainingDays: null,
      eventNote: 'next engine overhaul',
      reason: 'AD 2099-02-01 (g)(4): the AD says "At the next engine overhaul". Airworthy cannot date "next engine overhaul" — confirm manually.',
    }));
  });
  it('an event next to a number is still unknown (no computed date)', () => {
    const f = setup(action('g', [{ kind: 'hoursAfterEffective', hours: 50 }, { kind: 'event', event: 'next oil change' }]), { hoursPerDay: 1, days: 10 });
    expect(evaluateComponent(f, 'p', '2026-01-11', settings)[0]).toMatchObject({ status: 'unknown', dueHours: null, dueDate: null, forecastDate: null, eventNote: 'next oil change' });
  });
  it('"later" with an event is unknown', () => {
    const f = setup(action('g', [{ kind: 'hoursAfterEffective', hours: 50 }, { kind: 'event', event: 'next oil change' }], 'later'));
    expect(evaluateComponent(f, 'p', EFF, settings)[0]!.status).toBe('unknown');
  });
  it('an event-driven repeat after compliance is unknown and says when it was last done', () => {
    const f = setup(action('g1', [{ kind: 'monthsAfterEffective', months: 4 }], 'first', { repeat: g({ event: 'at every oil change', logic: 'first' as const }) }));
    f.compliance.push({ id: 'c', componentId: 'p', ruleId: 'r', actionId: 'g1', date: '2026-02-01', componentHours: 200, aircraftId: 'ac' });
    const [o] = evaluateComponent(f, 'p', '2026-03-01', settings);
    expect(o).toMatchObject({ status: 'unknown', eventNote: 'at every oil change', dueDate: null });
    expect(o!.reason).toBe('AD 2099-02-01 (g)(1): last done 2026-02-01; due at every oil change. Airworthy cannot date "at every oil change" — confirm manually.');
  });
  it('records gap: recurring, confirmed, no record, history starts after the AD, earliest deadline passed → overdue', () => {
    const recurring = action('i', [{ kind: 'hoursAfterEffective', hours: 50 }], 'first', { repeat: g({ hours: 100, logic: 'first' as const }) });
    const f = setup(recurring);
    f.components[0]!.baselineDate = '2026-03-01';
    f.events[0]!.date = '2026-03-01';
    const [o] = evaluateComponent(f, 'p', '2026-03-05', settings);
    expect(o).toMatchObject({ status: 'overdue', dueHours: null, dueDate: null });
    // Hours on 2026-01-01 lie in [0, 200]; earliest deadline = 0 + 50 = 50 h, and the part has 200 h.
    expect(o!.reason).toBe('AD 2099-02-01 (i): records gap: enter last inspection to clear. No compliance record, and the earliest possible first inspection was due at 50 h (part has 200 h).');
  });
  it('no records gap when the part\'s history covers the effective date: the initial compliance time runs', () => {
    const recurring = action('i', [{ kind: 'hoursAfterEffective', hours: 50 }], 'first', { repeat: g({ hours: 100, logic: 'first' as const }) });
    expect(evaluateComponent(setup(recurring), 'p', '2026-01-05', settings)[0]).toMatchObject({ status: 'ok', remainingHours: 50 });
  });
  it('rules awaiting review produce unknown obligations', () => {
    const f = setup(action('g', hundredOrTwelve), { status: 'needs_review' });
    expect(evaluateComponent(f, 'p', EFF, settings)[0]).toMatchObject({ status: 'unknown', reason: 'AD 2099-02-01 (g): the extracted rule is awaiting human review.' });
  });
  it('conditional actions are unknown until a human confirms; decisions can also exclude', () => {
    const f = setup(action('g2', hundredOrTwelve, 'first', { condition: g('Only engines with a repaired cylinder.') }));
    expect(evaluateComponent(f, 'p', EFF, settings)[0]!.status).toBe('unknown');
    f.decisions.push({ componentId: 'p', ruleId: 'r', actionId: 'g2', applies: true });
    expect(evaluateComponent(f, 'p', EFF, settings)[0]!.status).toBe('ok');
    f.decisions[0] = { componentId: 'p', ruleId: 'r', actionId: null, applies: false };
    expect(evaluateComponent(f, 'p', EFF, settings)).toEqual([]);
  });
  it('a spare part has no forecast date for hours', () => {
    const f = setup(action('g', [{ kind: 'hoursAfterEffective', hours: 50 }]));
    f.events.push({ id: 'e2', componentId: 'p', aircraftId: 'ac', type: 'remove', date: '2026-01-05', componentHours: 200 });
    expect(evaluateComponent(f, 'p', '2026-01-10', settings)[0]).toMatchObject({ remainingHours: 50, forecastDate: null });
  });
});

describe('records gap: earliest possible first deadline when hours on the effective date are not recorded', () => {
  // Shaped like AD 2010-04-05 (n): first at the later of 1,500 h TSN or 50 h after the effective date, then every 750 h.
  const demoLike = action('n', [{ kind: 'componentTotalHours', hours: 1500 }, { kind: 'hoursAfterEffective', hours: 50 }], 'later', {
    repeat: g({ hours: 750, logic: 'first' as const }),
  });
  /** A part entered on 2026-03-01 (history after the AD's 2026-01-01 effective date) with `hours` total, no compliance record. */
  function entered(a: Action, hours: number): FleetState {
    const f = setup(a);
    f.components[0]!.hoursAtBaseline = hours;
    f.components[0]!.baselineDate = '2026-03-01';
    f.events[0] = { ...f.events[0]!, date: '2026-03-01', componentHours: hours };
    return f;
  }

  it('a 100 h prop is not grounded: first inspection due at 1,500 h', () => {
    const [o] = evaluateComponent(entered(demoLike, 100), 'p', '2026-03-05', settings);
    expect(o).toMatchObject({ status: 'ok', dueHours: 1500, remainingHours: 1400 });
    expect(o!.reason).toBe('AD 2099-02-01 (n): first inspection due at 1,500 h (part has 100 h; earliest possible deadline, because its hours on 2026-01-01 are not recorded); 1400.0 h remaining. Forecast 2033-11-03 at 0.5 h/day (assumed).');
  });

  it('a range that spans both branches uses the earliest deadline (1,500 h, not 1,540 h)', () => {
    // Hours on the effective date in [0, 1490]: max(1500, H + 50) is 1,500 at H = 0 but 1,540 at H = 1490.
    const [o] = evaluateComponent(entered(demoLike, 1490), 'p', '2026-03-05', settings);
    expect(o).toMatchObject({ status: 'due_soon', dueHours: 1500, remainingHours: 10 });
  });

  it('once the earliest deadline is reached, it is a records gap and grounded', () => {
    const [o] = evaluateComponent(entered(demoLike, 1520), 'p', '2026-03-05', settings);
    expect(o).toMatchObject({ status: 'overdue', dueHours: null });
    expect(o!.reason).toBe('AD 2099-02-01 (n): records gap: enter last inspection to clear. No compliance record, and the earliest possible first inspection was due at 1,500 h (part has 1,520 h).');
  });

  it('a calendar deadline that has passed is a records gap even for a low-time part', () => {
    const a = action('i', [{ kind: 'componentTotalHours', hours: 1000 }, { kind: 'monthsAfterEffective', months: 1 }], 'first', { repeat: g({ hours: 100, logic: 'first' as const }) });
    const [o] = evaluateComponent(entered(a, 10), 'p', '2026-03-05', settings);
    expect(o!.status).toBe('overdue');
    expect(o!.reason).toContain('was due at 1,000 h or 2026-02-01 (part has 10 h)');
  });

  it('an event deadline cannot be bounded: records gap', () => {
    const a = action('i', [{ kind: 'event', event: 'next overhaul' }], 'first', { repeat: g({ hours: 100, logic: 'first' as const }) });
    const [o] = evaluateComponent(entered(a, 10), 'p', '2026-03-05', settings);
    expect(o!.status).toBe('overdue');
    expect(o!.reason).toContain(`depends on "next overhaul", so it can't be bounded`);
  });

  it('"before further flight" from the effective date is a records gap', () => {
    const a = action('i', [{ kind: 'beforeFurtherFlight' }], 'first', { repeat: g({ hours: 100, logic: 'first' as const }) });
    expect(evaluateComponent(entered(a, 10), 'p', '2026-03-05', settings)[0]!.reason).toContain('before further flight from 2026-01-01');
  });
});
