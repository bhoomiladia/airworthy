import { describe, expect, it } from 'vitest';
import { parseRule, ruleSchema } from '../src/dsl';
import { action, applies, g, rule } from './helpers';

const valid = () => rule('2099-08-01', '2026-01-01', [applies('engine', 'LYCOMING', ['O-320*'])], [action('g1', [{ kind: 'hoursAfterEffective', hours: 50 }])]);

describe('rule DSL schema', () => {
  it('accepts a valid rule, including every threshold kind', () => {
    const r = valid();
    r.actions[0]!.initial.value.thresholds = [
      { kind: 'hoursAfterEffective', hours: 50 },
      { kind: 'monthsAfterEffective', months: 12 },
      { kind: 'daysAfterEffective', days: 30 },
      { kind: 'componentTotalHours', hours: 2000 },
      { kind: 'calendarDate', date: '2027-01-01' },
      { kind: 'nextAnnual' },
      { kind: 'beforeFurtherFlight' },
      { kind: 'event', event: 'next oil change' },
    ];
    r.actions[0]!.repeat = g({ hours: 100, months: 12, event: 'every oil change', logic: 'first' as const });
    expect(parseRule(r)).toEqual({ ok: true, rule: r });
  });

  it('rejects malformed rules with readable issues', () => {
    const bad = (mutate: (r: ReturnType<typeof valid>) => void) => {
      const r = valid();
      mutate(r);
      const res = parseRule(r);
      return res.ok ? [] : res.issues;
    };
    expect(bad((r) => (r.adNumber.value = 'AD-123'))).toEqual(['adNumber.value: AD number like 2008-13-28']);
    expect(bad((r) => (r.effectiveDate.value = '01/02/2026'))[0]).toMatch(/effectiveDate.value: expected YYYY-MM-DD/);
    expect(bad((r) => r.actions.push(r.actions[0]!))).toEqual(['actions: action ids must be unique']);
    expect(
      bad((r) => {
        r.actions[0]!.repeat = g({ logic: 'first' }) as never; // deliberately invalid: no hours, months or event
      }),
    ).toEqual(['actions.0.repeat.value: repeat needs hours, months or event']);
    expect(bad((r) => (r.actions[0]!.id = 'G-1'))[0]).toMatch(/lowercase paragraph id/);
    expect(bad((r) => (r.actions = []))[0]).toMatch(/^actions:/);
    expect(bad((r) => (r.applicability[0]!.models.value = []))[0]).toMatch(/^applicability.0.models.value:/);
  });

  it('reports a non-object as a root issue', () => {
    expect(parseRule(null)).toEqual({ ok: false, issues: [expect.stringMatching(/^\(root\):/)] });
    expect(ruleSchema.safeParse({}).success).toBe(false);
  });
});
