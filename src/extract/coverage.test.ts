import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { Rule } from '../../packages/engine/src';
import { coverageParagraphs, coverageReport, readVerification, verifyRule } from './coverage';
import { locateInAd } from './verify';

const dir = join(__dirname, '../../packages/engine/test/fixtures');
const raw = (doc: string) => readFileSync(join(dir, 'raw', `${doc}.txt`), 'utf8');
const target = (doc: string): Rule => JSON.parse(readFileSync(join(dir, 'targets', `${doc}.json`), 'utf8')).rule;
const DOCS = ['2010-3113', '2013-17664', '2020-21440', '2023-02152', '2023-03796', '2023-05339', '2023-20445', '2024-25365', '2026-04281', '2026-17584', '2026-22785', 'E8-14312', 'E9-25290'];

describe('coverage check: values in the AD that no field uses', () => {
  it('flags the serial range EVAL saw dropped (AD 2020-21440) when nothing in the rule carries it', () => {
    const r = target('2020-21440');
    for (const a of r.applicability) { delete a.serials; delete a.excludes; delete a.conditionsNote; }
    const w = coverageReport(r, raw('2020-21440'));
    const range = w.find((x) => x.kind === 'serialRange');
    expect(range).toMatchObject({ value: '170061 through 180501', paragraph: '(c) Applicability' });
    expect(range!.reason).toMatch(/^Value in AD not used by any field: "170061 through 180501"/);
    expect(raw('2020-21440').slice(range!.span!.start, range!.span!.end)).toBe('170061 through 180501');
  });

  it('a conditions note that states the range counts as using it', () => {
    const r = target('2020-21440');
    for (const a of r.applicability) { delete a.serials; delete a.excludes; a.conditionsNote = { value: 'Only serial numbers 170061 through 180501, except those in table 1.', quote: 'serial number from 170061 through 180501', source: 'llm' }; }
    expect(coverageReport(r, raw('2020-21440')).filter((x) => x.kind === 'serialRange')).toEqual([]);
  });

  it('flags a dropped threshold number ("24 months")', () => {
    const r = target('2020-21440');
    r.actions[0]!.initial.value.thresholds = r.actions[0]!.initial.value.thresholds.filter((t) => t.kind !== 'monthsAfterEffective');
    expect(coverageReport(r, raw('2020-21440')).filter((x) => x.kind === 'number').map((x) => x.value)).toEqual(['24 months']);
  });

  it('flags a dropped action paragraph, but not follow-ups on a finding ("If any cracks are found…")', () => {
    const r = target('2023-02152');
    r.actions = r.actions.filter((a) => a.id !== 'g2');
    expect(coverageReport(r, raw('2023-02152')).map((x) => `${x.kind} ${x.value}`)).toEqual(['paragraph (g)(2)']);
    // E8-14312 (i) and (m) are "If any cracks are found, remove … before further flight": not modelled, not flagged.
    expect(coverageReport(target('E8-14312'), raw('E8-14312'))).toEqual([]);
  });

  it('roman-numeral items inside a numbered paragraph are not paragraph letters ((h)(2)(i) is not (i))', () => {
    expect(coverageReport(target('2026-17584'), raw('2026-17584')).filter((x) => x.kind === 'paragraph')).toEqual([]);
  });

  it('flags a dropped engine model, but not the aircraft names in "installed on" lists', () => {
    const r = target('2026-22785');
    const a = r.applicability[0]!;
    a.models.value = a.models.value.filter((m) => m !== 'IO-540-W1A5');
    delete a.conditionsNote;
    expect(coverageReport(r, raw('2026-22785')).filter((x) => x.kind === 'model').map((x) => x.value)).toEqual(['IO-540-W1A5']);
    // E9-25290 lists aircraft (PA-24, M-20B) and their engines (O-360-A1AD) in applicability; the rule is propellers.
    expect(coverageReport(target('E9-25290'), raw('E9-25290')).filter((x) => x.kind === 'model')).toEqual([]);
  });

  it('"O-540-J3A5" is not satisfied by "O-540-J3A5D" (whole tokens, not substrings)', () => {
    const r = target('2026-22785');
    const a = r.applicability[0]!;
    a.models.value = a.models.value.filter((m) => m !== 'O-540-J3A5');
    delete a.conditionsNote;
    expect(coverageReport(r, raw('2026-22785')).map((x) => x.value)).toContain('O-540-J3A5');
  });

  it('no number, serial or model noise on any draft target; paragraph warnings only where an action is not modelled', () => {
    for (const doc of DOCS) {
      const w = coverageReport(target(doc), raw(doc));
      expect(w.filter((x) => x.kind !== 'paragraph'), doc).toEqual([]);
    }
  });

  it('reads only applicability and compliance paragraphs (skips Subject, Unsafe Condition, credit, AMOCs)', () => {
    const headings = coverageParagraphs(raw('2023-03796')).map((p) => p.heading);
    expect(headings).toEqual(['(c) Applicability', '(f) Compliance', '(g) Required Action', '(h) Exception to the Service Information', '(i) Parts Installation Prohibition']);
    expect(coverageParagraphs('no AD structure here')).toEqual([]);
  });

  it('stored verification: new { fields, coverage } and legacy arrays both read', () => {
    const v = verifyRule(target('2010-3113'), raw('2010-3113'));
    expect(v.coverage.length).toBe(3);
    expect(readVerification(v)).toEqual({ ...v, acknowledgements: {} });
    expect(readVerification(v.fields)).toEqual({ fields: v.fields, coverage: null, acknowledgements: {} });
    expect(readVerification(null)).toEqual({ fields: [], coverage: null, acknowledgements: {} });
  });
});

describe('locateInAd', () => {
  it('prefers the AD body over a preamble that repeats the sentence', () => {
    const text = raw('E9-25290');
    const q = 'Within every 100 operating hours TIS after the last propeller hub ECI';
    const span = locateInAd(text, q)!;
    expect(span.start).toBeGreaterThan(text.indexOf('Repetitive Propeller Hub ECIs\n'));
  });
});

describe('coverage acknowledgements', () => {
  it('the demo seed acknowledges exactly the demo AD warnings, with the note; none are left unacknowledged', async () => {
    const { buildDemoData, PROP_AD_COVERAGE_NOTE } = await import('../demo/data');
    const { applyAcknowledgements, unacknowledged } = await import('./coverage');
    const d = buildDemoData('2026-12-21');
    for (const r of d.rules) {
      const text = d.docs.find((x) => x.id === r.adId)!.rawText;
      const acks = Object.fromEntries((r.coverageAcknowledgement?.keys ?? []).map((k) => [k, { note: r.coverageAcknowledgement!.note, by: null, at: '2026-12-21' }]));
      const stored = verifyRule(r.rule, text, undefined, acks);
      const cov = applyAcknowledgements(stored.coverage, stored.acknowledgements ?? {});
      expect(unacknowledged(cov), r.id).toBe(0);
      if (r.coverageAcknowledgement) {
        expect(cov.map((c) => c.key)).toEqual(['paragraph:F1', 'paragraph:G1', 'paragraph:G2']);
        expect(cov.every((c) => c.acknowledgement?.note === PROP_AD_COVERAGE_NOTE)).toBe(true);
      }
    }
    expect(PROP_AD_COVERAGE_NOTE).toMatch(/stricter than the AD/);
    expect(PROP_AD_COVERAGE_NOTE).toMatch(/record that earlier inspection as a compliance record/);
  });

  it('re-verification keeps acknowledgements for warnings that remain and drops the rest', () => {
    const r = target('2023-02152');
    r.actions = r.actions.filter((a) => a.id !== 'g2');
    const acks = { 'paragraph:G2': { note: 'covered by g1', by: 'acc-1', at: 't' }, 'number:99HOURS': { note: 'gone', by: 'acc-1', at: 't' } };
    expect(verifyRule(r, raw('2023-02152'), undefined, acks).acknowledgements).toEqual({ 'paragraph:G2': acks['paragraph:G2'] });
  });

  it('rows stored before keys existed get the same key on read', () => {
    const legacy = { fields: [], coverage: [{ kind: 'paragraph', value: '(g)(2)', paragraph: '(g) Required Actions', context: '', span: null, reason: '' }], acknowledgements: { 'paragraph:G2': { note: 'n', by: null, at: 't' } } };
    expect(readVerification(legacy).coverage![0]).toMatchObject({ key: 'paragraph:G2', acknowledgement: { note: 'n' } });
  });
});
