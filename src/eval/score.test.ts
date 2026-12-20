import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { Rule } from '../../packages/engine/src';
import { authorized } from './trigger';
import { scoreRule } from './score';

const target = (doc: string) => JSON.parse(readFileSync(join(__dirname, '../../packages/engine/test/fixtures/targets', `${doc}.json`), 'utf8')).rule as Rule;

describe('scoreRule', () => {
  it('a target scores 100% against itself', () => {
    for (const doc of ['2010-3113', '2026-22785', 'E9-25290']) {
      const s = scoreRule(target(doc), target(doc));
      expect([s.correct, s.extraActions, s.extraApplicability]).toEqual([s.total, 0, 0]);
    }
  });
  it('quotes and order do not matter; values do', () => {
    const t = target('2010-3113');
    const g = structuredClone(t);
    g.actions[0]!.initial.quote = 'something else';
    g.actions[0]!.initial.value.thresholds.reverse();
    expect(scoreRule(t, g).correct).toBe(scoreRule(t, g).total);
    g.actions[0]!.repeat!.value.hours = 500;
    expect(scoreRule(t, g).fields.filter((f) => !f.ok).map((f) => f.field)).toEqual(['actions[n].repeat']);
  });
  it('a missing rule scores 0', () => {
    expect(scoreRule(target('2010-3113'), null).correct).toBe(0);
  });
  it('counts extra actions', () => {
    const t = target('2010-3113');
    const g = structuredClone(t);
    g.actions.push({ ...g.actions[0]!, id: 'x' });
    expect(scoreRule(t, g).extraActions).toBe(1);
  });
});

describe('eval trigger auth', () => {
  it('needs the exact bearer token', () => {
    expect(authorized('Bearer abc', 'abc')).toBe(true);
    expect(authorized('Bearer abd', 'abc')).toBe(false);
    expect(authorized('abc', 'abc')).toBe(false);
    expect(authorized(undefined, 'abc')).toBe(false);
    expect(authorized('Bearer abc', undefined)).toBe(false);
  });
});
