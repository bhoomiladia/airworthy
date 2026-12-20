import { describe, expect, it } from 'vitest';
import { addDays, addMonths, diffDays, fromDayNumber, isIsoDate, maxDate, minDate, toDayNumber } from '../src/dates';

describe('dates', () => {
  it('round-trips day numbers', () => {
    expect(toDayNumber('1970-01-01')).toBe(0);
    for (const d of ['2000-02-29', '2026-12-31', '1999-03-01', '2100-02-28']) expect(fromDayNumber(toDayNumber(d))).toBe(d);
  });
  it('adds days across months, years and leap days', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });
  it('adds months, clamping to month end', () => {
    expect(addMonths('2026-01-31', 1)).toBe('2026-02-28');
    expect(addMonths('2028-01-31', 1)).toBe('2028-02-29');
    expect(addMonths('2026-11-15', 14)).toBe('2028-01-15');
    expect(addMonths('2026-03-15', -3)).toBe('2025-12-15');
  });
  it('diffs, min and max', () => {
    expect(diffDays('2027-01-01', '2026-01-01')).toBe(365);
    expect(minDate(['2026-05-01', '2026-01-01'])).toBe('2026-01-01');
    expect(maxDate(['2026-05-01', '2026-01-01'])).toBe('2026-05-01');
    expect(minDate([])).toBeNull();
    expect(maxDate([])).toBeNull();
  });
  it('validates ISO dates', () => {
    expect(isIsoDate('2026-02-29')).toBe(false);
    expect(isIsoDate('2026-13-01')).toBe(false);
    expect(isIsoDate('26-01-01')).toBe(false);
    expect(() => addDays('2026-02-30', 1)).toThrow(/Invalid ISO date/);
  });
});
