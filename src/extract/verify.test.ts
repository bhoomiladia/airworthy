import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { Rule } from '../../packages/engine/src';
import { groundingReport, modelsIn, numbersIn, valueProblem } from './verify';

const dir = join(__dirname, '../../packages/engine/test/fixtures');
const docs = readdirSync(join(dir, 'targets')).filter((f) => f.endsWith('.json')).map((f) => f.replace(/\.json$/, ''));
const load = (doc: string) => ({
  text: readFileSync(join(dir, 'raw', `${doc}.txt`), 'utf8'),
  rule: JSON.parse(readFileSync(join(dir, 'targets', `${doc}.json`), 'utf8')).rule as Rule,
});
/** Pretend every leaf came from the LLM, so the verifier checks it. */
const asLlm = (rule: Rule): Rule => JSON.parse(JSON.stringify(rule).replace(/"source":"human"/g, '"source":"llm"'));

describe('groundingReport on the fixture targets (as if extracted by the LLM)', () => {
  it.each(docs)('%s: every field verifies', (doc) => {
    const { text, rule } = load(doc);
    const failed = groundingReport(asLlm(rule), text).filter((v) => v.state !== 'verified').map((v) => `${v.path}: ${v.reason}`);
    expect(failed).toEqual([]);
  });
});

describe('groundingReport catches wrong values', () => {
  const { text, rule } = load('2010-3113');
  const llm = asLlm(rule);
  const failedPaths = (r: Rule) => groundingReport(r, text).filter((v) => v.state === 'failed').map((v) => `${v.path}: ${v.reason}`);

  it('a changed repeat interval (750 → 500 h)', () => {
    const r = structuredClone(llm);
    r.actions[0]!.repeat!.value.hours = 500;
    expect(failedPaths(r)).toEqual(['actions[0].repeat: 500 hours does not appear in the quote.']);
  });
  it('swapped whichever-later logic', () => {
    const r = structuredClone(llm);
    r.actions[0]!.initial.value.logic = 'first';
    expect(failedPaths(r)).toEqual(['actions[0].initial: Value says "whichever occurs first", but the quote says later.']);
  });
  it('an invented serial range', () => {
    const r = structuredClone(llm);
    r.applicability[0]!.serials!.value = { ranges: [{ from: '700000', to: '799999' }], list: [], allSerials: false };
    expect(failedPaths(r)).toEqual(['applicability[0].serials: Serials 700000, 799999 not in the quote.']);
  });
  it('a quote that is not in the AD, and a missing quote', () => {
    const r = structuredClone(llm);
    r.actions[0]!.description.quote = 'Replace the propeller hub every 10 hours.';
    r.effectiveDate.quote = null;
    expect(failedPaths(r)).toEqual(['effectiveDate: No quote from the AD text.', 'actions[0].description: Quote not found in the AD text.']);
  });
  it('an invented model that is nowhere in the AD', () => {
    const r = structuredClone(llm);
    r.applicability[0]!.models.value = ['1A103/TCM*', '1A200/FA'];
    expect(failedPaths(r)).toEqual(['applicability[0].models: Model 1A200/FA not in the AD text.']);
  });
  it('a wrong effective date', () => {
    const r = structuredClone(llm);
    r.effectiveDate.value = '2010-03-11';
    expect(failedPaths(r)).toEqual(['effectiveDate: The date 2010-03-11 does not appear in the quote.']);
  });
  it('gives offsets into the original text', () => {
    const v = groundingReport(llm, text).find((x) => x.path === 'actions[0].repeat')!;
    expect(v.state).toBe('verified');
    expect(text.slice(v.quoteSpan!.start, v.quoteSpan!.end).replace(/\s+/g, ' ')).toBe('Thereafter, for all propellers, within every additional 750 operating hours TIS');
  });
  it('leaves human edits unchecked', () => {
    const r = structuredClone(llm);
    r.actions[0]!.repeat = { ...r.actions[0]!.repeat!, value: { hours: 500, logic: 'first' }, source: 'human' };
    expect(groundingReport(r, text).find((x) => x.path === 'actions[0].repeat')!.state).toBe('human');
  });
});

describe('helpers', () => {
  it('expands abbreviated model lists and tables', () => {
    const m = modelsIn('IO-470-D, -E, and -G; O-470-A.\nO-540........  -J1A5D, -J2B5D, -\n          J3C5D.\n');
    for (const x of ['IO470D', 'IO470E', 'IO470G', 'O470A', 'O540J1A5D', 'O540J2B5D', 'O540J3C5D']) expect(m.has(x)).toBe(true);
    expect(m.has('O540J9Z9')).toBe(false);
  });
  it('reads numbers with commas, decimals and words', () => {
    expect(numbersIn('within 1,500 hours or twelve months, or 12.5 h')).toEqual([1500, 12.5, 12]);
  });
  it('models: patterns and "all models" go to a human; others must appear', () => {
    expect(valueProblem('applicability[0].models', ['()HC-()2Y(K,R)-()', '*'], 'anything')).toBeNull();
    expect(valueProblem('applicability[0].models', ['O-235-L2C'], 'Lycoming O-235-L2C engines')).toBeNull();
    expect(valueProblem('applicability[0].models', ['O-320-A1A'], 'Lycoming O-235-L2C engines')).toBe('Model O-320-A1A not in the AD text.');
    expect(valueProblem('applicability[0].models', ['O-320-A1A'], 'engines listed in Table 1', 'Table 1: O-320-A1A, O-320-B2B')).toBeNull();
  });
});
