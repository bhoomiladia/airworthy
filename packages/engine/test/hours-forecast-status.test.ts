import { describe, expect, it } from 'vitest';
import type { Obligation } from '../../../shared/contract';
import { forecastDateForHours, utilization } from '../src/forecast';
import { componentLabel, paragraph } from '../src/format';
import { aircraftHours, componentHoursAt, installationAt, installedOn } from '../src/hours';
import { evaluateAircraft, statusOf, worstObligation, worstStatus } from '../src/status';
import { daily, emptyFleet, settings } from './helpers';

function fleet() {
  const f = emptyFleet();
  f.aircraft.push({ id: 'a', registration: 'N1AW' }, { id: 'b', registration: 'N2AW' });
  f.components.push({ id: 'c', kind: 'engine', make: 'Lycoming', model: 'O-320', serial: 'L-1', hoursAtBaseline: 100, baselineDate: '2026-01-01' });
  return f;
}

describe('hours', () => {
  it('a part never installed keeps its baseline hours', () => {
    const f = fleet();
    f.flights.push(...daily('a', '2026-01-01', 10, 1));
    expect(componentHoursAt(f, 'c', '2026-02-01')).toBe(100);
    expect(installationAt(f, 'c', '2026-02-01')).toBeNull();
  });
  it('returns baseline hours before the baseline date', () => {
    expect(componentHoursAt(fleet(), 'c', '2025-06-01')).toBe(100);
  });
  it('a part installed before its baseline accrues from the day after the baseline', () => {
    const f = fleet();
    f.events.push({ id: 'e', componentId: 'c', aircraftId: 'a', type: 'install', date: '2025-12-01', componentHours: 80 });
    f.flights.push(...daily('a', '2025-12-25', 10, 1)); // Dec 25 – Jan 3: the 8 flights up to Jan 1 are in the baseline
    expect(componentHoursAt(f, 'c', '2026-01-03')).toBe(102); // + Jan 2 and Jan 3
  });
  it('flights on the install day do not count; flights on the removal day do', () => {
    const f = fleet();
    f.events.push(
      { id: 'i', componentId: 'c', aircraftId: 'a', type: 'install', date: '2026-01-05', componentHours: 100 },
      { id: 'r', componentId: 'c', aircraftId: 'a', type: 'remove', date: '2026-01-07', componentHours: 102 },
    );
    f.flights.push(...daily('a', '2026-01-05', 5, 1)); // 5th, 6th, 7th, 8th, 9th
    expect(componentHoursAt(f, 'c', '2026-01-06')).toBe(101);
    expect(componentHoursAt(f, 'c', '2026-01-09')).toBe(102); // anchored by the removal event
    expect(installedOn(f, 'a', '2026-01-06')).toEqual([{ componentId: 'c', since: '2026-01-05' }]);
    expect(installedOn(f, 'a', '2026-01-07')).toEqual([]);
    expect(aircraftHours(f, 'a', '2026-01-05', '2026-01-09')).toBe(5);
  });
  it('rejects unknown components', () => {
    expect(() => componentHoursAt(fleet(), 'nope', '2026-01-01')).toThrow(/Unknown component/);
  });
});

describe('forecast', () => {
  it('uses the mean of the last 30 days', () => {
    const f = fleet();
    f.flights.push(...daily('a', '2026-01-01', 60, 1), { aircraftId: 'a', date: '2026-03-01', hours: 15 });
    expect(utilization(f, 'a', '2026-03-01')).toEqual({ hoursPerDay: 1.5, isFallback: false });
  });
  it('falls back to 0.5 h/day with no flight logs, and flags it', () => {
    expect(utilization(fleet(), 'a', '2026-03-01')).toEqual({ hoursPerDay: 0.5, isFallback: true });
  });
  it('an aircraft that has logs but did not fly recently has 0 h/day', () => {
    const f = fleet();
    f.flights.push({ aircraftId: 'a', date: '2025-01-01', hours: 3 });
    expect(utilization(f, 'a', '2026-03-01')).toEqual({ hoursPerDay: 0, isFallback: false });
  });
  it('turns remaining hours into a date', () => {
    expect(forecastDateForHours(6, 1.5, '2026-06-30')).toBe('2026-07-04');
    expect(forecastDateForHours(7, 1.5, '2026-06-30')).toBe('2026-07-05');
    expect(forecastDateForHours(-1, 1.5, '2026-06-30')).toBe('2026-06-30');
    expect(forecastDateForHours(5, 0, '2026-06-30')).toBeNull();
  });
});

describe('status roll-ups and formatting', () => {
  it('maps obligation status and takes the worst', () => {
    expect(['overdue', 'due_soon', 'unknown', 'ok', 'complied'].map((s) => statusOf(s as Obligation['status']))).toEqual(['grounded', 'attention', 'unknown', 'ok', 'ok']);
    expect(worstStatus([])).toBe('ok');
    expect(worstStatus(['ok', 'unknown', 'attention'])).toBe('attention');
    expect(worstStatus(['attention', 'grounded', 'unknown'])).toBe('grounded');
  });
  it('picks the most urgent open obligation', () => {
    const o = (id: string, status: Obligation['status'], remainingHours: number | null, remainingDays: number | null = null) =>
      ({ id, status, remainingHours, remainingDays }) as Obligation;
    expect(worstObligation([])).toBeNull();
    expect(worstObligation([o('x', 'complied', null)])).toBeNull();
    expect(worstObligation([o('a', 'ok', 40), o('b', 'due_soon', 9), o('c', 'due_soon', 3)])!.id).toBe('c');
    expect(worstObligation([o('a', 'ok', null, 100), o('b', 'ok', null, 20)])!.id).toBe('b');
    expect(worstObligation([o('a', 'ok', 5), o('b', 'ok', 5)])!.id).toBe('a');
  });
  it('an aircraft with no parts is ok', () => {
    expect(evaluateAircraft(fleet(), 'a', '2026-01-01', settings)).toMatchObject({ status: 'ok', obligations: [], openObligations: 0, worstObligation: null });
    expect(() => evaluateAircraft(fleet(), 'zz', '2026-01-01', settings)).toThrow(/Unknown aircraft/);
  });
  it('formats paragraphs and labels', () => {
    expect(paragraph('g1')).toBe('(g)(1)');
    expect(paragraph('h')).toBe('(h)');
    expect(paragraph('p1i')).toBe('(p)(1)(i)');
    expect(paragraph('1x2')).toBe('(1x2)');
    expect(componentLabel({ kind: 'engine', serial: 'L-48213-51A' })).toBe('Engine L-48213-51A');
  });
});
