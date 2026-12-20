/**
 * Coverage check: the quote verifier proves that what the rule says is in the AD, but not that everything the AD
 * says made it into the rule (EVAL: AD 2020-21440 lost "serial number from 170061 through 180501").
 * This scans the AD's applicability and compliance paragraphs for values a rule would need and warns about each one
 * that no rule field uses:
 *  - numbers with a time unit ("50 hours", "24 months", "twelve months", "100-hour"), in applicability + compliance;
 *  - serial ranges ("serial number from 170061 through 180501", "S/N 1001 to 1050"), in applicability + compliance;
 *  - engine-style model names ("IO-470-D", "O-320-H2AD"), in applicability only (compliance paragraphs are full of
 *    part numbers that look like models).
 * "Used" means the value appears in any non-quote value of the rule: a threshold, interval, serial filter, model
 * pattern (wildcards included) or free text such as a conditionsNote. Warnings never block approval.
 * Known gaps: dates, single serials, serial tables and propeller-style models ("1A103/TCM6958") are not scanned.
 */
import { normalizeText, type Rule } from '../../packages/engine/src';
import type { CoverageAcknowledgement, CoverageWarning, FieldVerification } from '../../shared/contract';
import { adSections } from './sections';
import { groundedLeaves, groundingReport, locateInAd, modelsIn, numbersIn } from './verify';

const MAX_WARNINGS = 25;

/** A paragraph heading alone between blank lines: "(c) Applicability", "Repetitive ECIs", "(g) Required Actions". */
const HEADING = /(?<=\n[ \t]*\n)[ \t]*(?:\(([a-z])\)[ \t]+)?([A-Z][A-Za-z]*(?:[ ,/-]+[A-Za-z()]+){0,7})[ \t]*(?=\n[ \t]*\n)/g;
/** Paragraphs that carry no applicability or compliance values (or carry values a rule must not use). */
const SKIP = /^(Effective Date|Affected ADs?|Subject|Unsafe Condition|Reason|Credit for Previous Actions?|Previous Credit|Special Flight Permits?|No Reporting Requirement|Reporting Requirement|No Return of Parts|Alternative Methods|Related Information|Additional Information|Material Incorporated)/i;

type Paragraph = { heading: string; start: number; end: number; applicability: boolean };

/** Applicability and compliance paragraphs of the AD body, as offsets into adText. */
export function coverageParagraphs(adText: string): Paragraph[] {
  const body = adSections(adText);
  const part = body.foundBody ? body.parts[body.parts.length - 1]! : { start: 0, end: adText.length };
  const slice = adText.slice(part.start, part.end);
  const heads = [...slice.matchAll(HEADING)].filter((m) => !/^(Federal|Rules|Department)/.test(m[2]!));
  const firstApp = heads.findIndex((m) => /^Applicability\b/i.test(m[2]!));
  if (firstApp < 0) return [];
  const out: Paragraph[] = [];
  for (let i = firstApp; i < heads.length; i++) {
    const m = heads[i]!;
    const name = m[2]!.trim();
    if (SKIP.test(name)) continue;
    const start = part.start + m.index! + m[0].length;
    const end = i + 1 < heads.length ? part.start + heads[i + 1]!.index! : part.end;
    out.push({ heading: m[1] ? `(${m[1]}) ${name}` : name, start, end, applicability: /^Applicability\b/i.test(name) });
  }
  return out;
}

/** Every value of the rule except quotes and sources, as strings and numbers. */
function ruleValues(v: unknown, key = '', out: { strings: string[]; numbers: Set<number> } = { strings: [], numbers: new Set() }) {
  if (key === 'quote' || key === 'source') return out;
  if (typeof v === 'number') out.numbers.add(v);
  else if (typeof v === 'string') {
    out.strings.push(v);
    for (const n of numbersIn(v)) out.numbers.add(n);
  } else if (Array.isArray(v)) v.forEach((x) => ruleValues(x, key, out));
  else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) ruleValues(x, k, out);
  return out;
}

const alnum = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, '');
const NUMBER = String.raw`\d[\d,]*(?:\.\d+)?|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|eighteen|twenty-four|twenty|thirty-six|thirty|sixty|ninety`;
const UNIT_NUMBER = new RegExp(String.raw`\b(${NUMBER})(?:\s+calendar)?(?:\s+|-)(hours?|months?|days?|years?|cycles?|landings?)\b`, 'gi');
const SERIAL_ID = String.raw`[A-Z0-9][A-Z0-9-]*\d[A-Z0-9-]*`;
const RANGE = new RegExp(String.raw`\b(${SERIAL_ID})\s+(?:through|thru|to)\s+(${SERIAL_ID})\b`, 'g');
const PART_NUMBER = /\b(?:P\/N|part numbers?|PN)\s*[A-Z0-9][A-Z0-9-]*/gi;

const TIMING = /\bwithin\s+(?:the\s+)?(?:next\s+|every\s+(?:additional\s+)?)?(?:\d|[a-z-]+\s+(?:\w+\s+)?(?:hours?|days?|months?))|upon reaching|before (?:further|next) flight|at intervals|thereafter|at the next\b/i;
const VERB = /\b(?:inspect|replace|remove|perform|accomplish|rework|install|repair|check|measure|test|modify|overhaul|do)\b/i;
const ROMAN = /^(?:i|ii|iii|iv|v|vi|vii|viii|ix|x)$/;
const MARKER = /^[ \t]+\(([a-z]|\d{1,2})\)[ \t]/gm;

/**
 * Sub-paragraphs of a compliance paragraph that require an action at a time ("(1) … within 30 days … remove …"),
 * with the action id the DSL would give them ("g1", or "f" for a lettered paragraph in older ADs).
 */
type SubParagraph = { id: string; label: string; index: number; end: number; length: number };
function actionParagraphs(p: Paragraph, text: string): SubParagraph[] {
  const headLetter = /^\(([a-z])\)/.exec(p.heading)?.[1] ?? null;
  // Roman numerals inside a numbered sub-paragraph ("(h)(2)(i)") belong to it; they are not paragraph letters.
  const markers: RegExpMatchArray[] = [];
  let inNumbered = false;
  for (const m of text.matchAll(MARKER)) {
    const isNumber = /\d/.test(m[1]!);
    if (!isNumber && inNumbered && ROMAN.test(m[1]!)) continue;
    inNumbered = isNumber;
    markers.push(m);
  }
  const out: SubParagraph[] = [];
  if (!markers.length) {
    if (headLetter && TIMING.test(text) && VERB.test(text)) out.push({ id: headLetter, label: `(${headLetter})`, index: 0, end: text.length, length: Math.min(text.length, 200) });
    return out;
  }
  let letter = headLetter;
  markers.forEach((m, i) => {
    const isNumber = /\d/.test(m[1]!);
    if (!isNumber) letter = m[1]!;
    if (!letter) return;
    const end = i + 1 < markers.length ? markers[i + 1]!.index! : text.length;
    const sub = text.slice(m.index!, end);
    if (!TIMING.test(sub) || !VERB.test(sub)) return;
    if (/^\([a-z0-9]+\)\s+If\b/.test(sub.trim())) return; // follow-up on a finding ("If any cracks are found, …"): not modelled
    const id = isNumber ? `${letter}${m[1]}` : letter;
    const label = isNumber ? `(${letter})(${m[1]})` : `(${letter})`;
    const start = m.index! + m[0].search(/\(/);
    out.push({ id, label, index: start, end, length: Math.min(sub.trimEnd().length - (start - m.index!), 200) });
  });
  return out;
}

function lineAround(adText: string, start: number, end: number): { context: string; span: { start: number; end: number } } {
  const from = adText.lastIndexOf('\n', start) + 1;
  const toNl = adText.indexOf('\n', end);
  const to = toNl < 0 ? adText.length : toNl;
  return { context: adText.slice(from, to).replace(/\s+/g, ' ').trim(), span: { start, end } };
}

export function coverageReport(rule: Rule, adText: string): CoverageWarning[] {
  const paragraphs = coverageParagraphs(adText);
  if (!paragraphs.length) return [];
  const used = ruleValues(rule);
  // Whole tokens, so "O-540-J3A5" is not satisfied by "O-540-J3A5D", nor serial 1001 by 10012.
  const usedTokens = new Set(used.strings.flatMap((x) => x.split(/[\s,;:()"']+/)).map(alnum).filter(Boolean));
  const patterns = rule.applicability.flatMap((a) => a.models.value);
  const actionIds = rule.actions.map((a) => a.id);
  // Where the actions' quotes sit in the AD: a sub-paragraph an action quotes from is covered whatever its id.
  const actionSpans = groundedLeaves(rule.actions).flatMap((l) => (l.quote ? [locateInAd(adText, l.quote)] : [])).filter((x): x is { start: number; end: number } => x !== null);
  const out: CoverageWarning[] = [];
  const seen = new Set<string>();
  const warn = (kind: CoverageWarning['kind'], value: string, p: Paragraph, start: number, end: number) => {
    const key = `${kind}:${alnum(value)}`;
    if (seen.has(key)) return;
    seen.add(key);
    out.push({ key, kind, value, paragraph: p.heading, ...lineAround(adText, start, end), acknowledgement: null, reason: `Value in AD not used by any field: "${value}" (${p.heading}). Check for a missing threshold, serial range, model or action, or say why in a conditions note.` });
  };

  for (const p of paragraphs) {
    const text = adText.slice(p.start, p.end);
    for (const m of text.matchAll(UNIT_NUMBER)) {
      const n = numbersIn(m[1]!)[0];
      if (n === undefined) continue;
      const unit = m[2]!.toLowerCase();
      const ok = used.numbers.has(n) || (unit.startsWith('year') && used.numbers.has(n * 12)) || (unit.startsWith('day') && n % 30 === 0 && used.numbers.has(n / 30));
      if (!ok) warn('number', normalizeText(m[0]).replace(/-/g, ' '), p, p.start + m.index!, p.start + m.index! + m[0].length);
    }
    for (const m of text.matchAll(RANGE)) {
      const before = text.slice(Math.max(0, m.index! - 120), m.index!);
      if (!/serial|S\/N/i.test(before)) continue;
      if (!/\d/.test(m[1]!) || !/\d/.test(m[2]!)) continue;
      if (usedTokens.has(alnum(m[1]!)) && usedTokens.has(alnum(m[2]!))) continue;
      warn('serialRange', `${m[1]} through ${m[2]}`, p, p.start + m.index!, p.start + m.index! + m[0].length);
    }
    if (!p.applicability) for (const sub of actionParagraphs(p, text)) {
      if (actionIds.some((id) => id === sub.id || id.startsWith(sub.id) || sub.id.startsWith(id))) continue;
      const from = p.start + sub.index, to = p.start + sub.end;
      if (actionSpans.some((q) => q.start < to && q.end > from)) continue;
      warn('paragraph', sub.label, p, p.start + sub.index, p.start + sub.index + sub.length);
    }
    if (!p.applicability || patterns.includes('*')) continue;
    // Only models of a family the rule itself names ("IO" for IO-470-D): other model-like names in applicability are
    // usually the aircraft the part is installed on ("PA-24", "M-20B").
    const families = new Set(patterns.map(family).filter(Boolean));
    // Parentheses hold alternate designations ('-A1A (O-435-21)') that would reset the base of the suffix lists.
    const appText = text.replace(PART_NUMBER, ' ').replace(/\([^)]*\)/g, ' ');
    for (const model of modelsIn(appText)) {
      if (!families.has(family(model))) continue;
      if (modelUsed(model, patterns, usedTokens)) continue;
      const at = findModel(text, model);
      warn('model', at ? at.text : dashed(model), p, at ? p.start + at.index : p.start, at ? p.start + at.index + at.text.length : p.start);
    }
  }
  return out.slice(0, MAX_WARNINGS);
}

/** "O235" (from "O-235"): a family name without a dash model. */
const isFamilyName = (model: string) => /^[A-Z]+\d+$/.test(model);

/** Leading letters of a model: "IO-470-D" / "IO470D" → "IO". */
const family = (model: string) => /^[A-Z]+/.exec(model.toUpperCase())?.[0] ?? '';

function modelUsed(model: string, patterns: string[], usedTokens: Set<string>): boolean {
  if (usedTokens.has(model)) return true;
  return patterns.some((pat) => {
    const a = alnum(pat);
    if (pat.endsWith('*')) return model.startsWith(alnum(pat.slice(0, -1)));
    if (pat.includes('(')) return a.includes(model) || model.includes(a);
    return a === model || (isFamilyName(model) && a.startsWith(model)); // the AD names the family ("O-235"), the rule its dash models
  });
}

/** "IO540W1A5" → "IO-540-W1A5", for models the AD writes only in abbreviated list form ("IO-540 … -W1A5"). */
const dashed = (model: string) => model.replace(/^([A-Z]+)(\d+)([A-Z0-9]+)?$/, (_, f: string, n: string, rest?: string) => `${f}-${n}${rest ? `-${rest}` : ''}`);

/** Where a model (alnum form) is written in the text, for highlighting. Abbreviated forms ("-E") fall back to null. */
function findModel(text: string, model: string): { index: number; text: string } | null {
  for (const m of text.matchAll(/\b[A-Z]{1,8}-\d{2,4}[A-Z]?(?:-[A-Z0-9]+)?\b/g)) if (alnum(m[0]) === model) return { index: m.index!, text: m[0] };
  return null;
}

/**
 * What ad_rule.verification_json holds: `{ fields, coverage }`. Rows written before the coverage check hold a plain
 * FieldVerification[]; for those `coverage` is null and readers compute it from the rule and AD text.
 */
export type Acknowledgements = Record<string, CoverageAcknowledgement>;
export type StoredVerification = { fields: FieldVerification[]; coverage: CoverageWarning[]; acknowledgements?: Acknowledgements };

/** Stored verification; `coverage` comes back with acknowledgements applied. */
export function readVerification(v: unknown): { fields: FieldVerification[]; coverage: CoverageWarning[] | null; acknowledgements: Acknowledgements } {
  if (Array.isArray(v)) return { fields: v as FieldVerification[], coverage: null, acknowledgements: {} };
  if (v && typeof v === 'object' && Array.isArray((v as StoredVerification).fields)) {
    const s = v as StoredVerification;
    const acks = s.acknowledgements ?? {};
    return { fields: s.fields, coverage: Array.isArray(s.coverage) ? applyAcknowledgements(s.coverage, acks) : null, acknowledgements: acks };
  }
  return { fields: [], coverage: null, acknowledgements: {} };
}

export function applyAcknowledgements(coverage: CoverageWarning[], acks: Acknowledgements): CoverageWarning[] {
  // `key` is missing on rows stored before acknowledgements existed: derive it the same way coverageReport does.
  return coverage.map((c) => {
    const key = c.key ?? `${c.kind}:${alnum(c.value)}`;
    return { ...c, key, acknowledgement: acks[key] ?? null };
  });
}

export const unacknowledged = (coverage: CoverageWarning[]) => coverage.filter((c) => !c.acknowledgement).length;

/**
 * Field verification plus coverage, ready to store. Acknowledgements are kept for warnings that still exist after a
 * re-verification and dropped for those that went away.
 */
export function verifyRule(rule: Rule, adText: string, fields: FieldVerification[] = groundingReport(rule, adText), acks: Acknowledgements = {}): StoredVerification {
  const coverage = coverageReport(rule, adText);
  const live = new Set(coverage.map((c) => c.key));
  const kept = Object.fromEntries(Object.entries(acks).filter(([k]) => live.has(k)));
  return { fields, coverage, ...(Object.keys(kept).length ? { acknowledgements: kept } : {}) };
}
