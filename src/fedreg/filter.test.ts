import { describe, expect, it } from 'vitest';
import { classifyFrDocument, type FrDocument } from './filter';

// Rows modelled on real Federal Register search results (document numbers as observed).
const doc = (over: Partial<FrDocument>): FrDocument => ({
  document_number: '2026-22785',
  title: 'Airworthiness Directives; Lycoming Engines',
  type: 'Rule',
  action: 'Final rule.',
  publication_date: '2026-11-09',
  ...over,
});

describe('classifyFrDocument', () => {
  it('keeps final-rule ADs, including immediately adopted ones', () => {
    expect(classifyFrDocument(doc({}))).toBeNull();
    expect(classifyFrDocument(doc({ document_number: '2013-25342', action: 'Final rule; request for comments.' }))).toBeNull();
  });
  it('drops non-AD FAA rules', () => {
    expect(classifyFrDocument(doc({ document_number: '2025-13972', title: 'Modernization of Special Airworthiness Certification' }))).toBe('not_ad');
  });
  it('drops proposed rules', () => {
    expect(classifyFrDocument(doc({ document_number: '04-21052', type: 'Proposed Rule', action: 'Notice of proposed rulemaking (NPRM).' }))).toBe('proposed_rule');
    expect(classifyFrDocument(doc({ action: 'Supplemental notice of proposed rulemaking (SNPRM); reopening of comment period.' }))).toBe('proposed_rule');
  });
  it('drops corrections that only correct an existing AD', () => {
    expect(classifyFrDocument(doc({ document_number: '2016-13226', action: 'Final rule; correction.' }))).toBe('correction');
    expect(classifyFrDocument(doc({ document_number: 'X98-31019', type: 'Correction', action: null }))).toBe('correction');
    expect(classifyFrDocument(doc({ action: 'Final rule; correcting amendment.' }))).toBe('correction');
    expect(classifyFrDocument(doc({ title: 'Airworthiness Directives; Piper Aircraft, Inc. Airplanes; Correction' }))).toBe('correction');
    expect(classifyFrDocument(doc({ correction_of: '2016-11111' }))).toBe('correction');
  });
  it('drops withdrawals and anything that is not a final rule', () => {
    expect(classifyFrDocument(doc({ action: 'Final rule; withdrawal.' }))).toBe('withdrawal');
    expect(classifyFrDocument(doc({ type: 'Notice', action: 'Notice.' }))).toBe('not_final_rule');
  });
});
