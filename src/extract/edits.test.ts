import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { Rule } from '../../packages/engine/src';
import { markHumanEdits } from './edits';
import { groundedLeaves } from './verify';

const llm = JSON.parse(readFileSync(join(__dirname, '../../packages/engine/test/fixtures/targets/2010-3113.json'), 'utf8').replace(/"source": ?"human"/g, '"source":"llm"')).rule as Rule;
const sources = (r: Rule) => Object.fromEntries(groundedLeaves(r).map((l) => [l.path, l.source]));

describe('markHumanEdits', () => {
  it('marks only changed leaves as human', () => {
    const next = structuredClone(llm);
    next.actions[0]!.repeat!.value.hours = 600;
    const s = sources(markHumanEdits(llm, next));
    expect(s['actions[0].repeat']).toBe('human');
    expect(Object.entries(s).filter(([, v]) => v === 'human').map(([k]) => k)).toEqual(['actions[0].repeat']);
  });
  it('a changed quote alone is an edit', () => {
    const next = structuredClone(llm);
    next.effectiveDate.quote = 'effective March 10, 2010';
    expect(sources(markHumanEdits(llm, next)).effectiveDate).toBe('human');
  });
  it('ignores a client claiming "llm" for an edited leaf, or "human" for an untouched one', () => {
    const next = structuredClone(llm);
    next.adNumber = { ...next.adNumber, value: '2010-04-06', source: 'llm' };
    next.effectiveDate.source = 'human';
    const s = sources(markHumanEdits(llm, next));
    expect([s.adNumber, s.effectiveDate]).toEqual(['human', 'llm']);
  });
  it('a rule written from scratch is all human', () => {
    expect(new Set(Object.values(sources(markHumanEdits(null, llm))))).toEqual(new Set(['human']));
  });
});
