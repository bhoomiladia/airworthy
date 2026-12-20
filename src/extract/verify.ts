/**
 * Quote verifier. For every Grounded leaf of a rule:
 *  1. the quote must be found in the AD text (normalized whitespace, quotes, dashes, hyphenation and case), and
 *  2. the value must be consistent with the quote: every number, date, model, serial endpoint and the
 *     whichever-first/later logic the value claims must appear in the quoted words.
 * `quoteSpan` offsets point into the ORIGINAL AD text, for highlighting. Human-entered leaves are not checked.
 */
import { locateQuote, normalizeText, type Rule } from '../../packages/engine/src';
import type { FieldVerification } from '../../shared/contract';
import { adSections } from './sections';

type Leaf = { path: string; value: unknown; quote: string | null; source: 'llm' | 'human' };

/** Every Grounded leaf in a rule, with a JSON path like "actions[0].repeat". */
export function groundedLeaves(value: unknown, path = ''): Leaf[] {
  if (Array.isArray(value)) return value.flatMap((v, i) => groundedLeaves(v, `${path}[${i}]`));
  if (value && typeof value === 'object') {
    const o = value as Record<string, unknown>;
    if ('quote' in o && 'source' in o && 'value' in o) return [{ path, value: o.value, quote: (o.quote as string | null) ?? null, source: o.source as Leaf['source'] }];
    return Object.entries(o).flatMap(([k, v]) => groundedLeaves(v, path ? `${path}.${k}` : k));
  }
  return [];
}

const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const WORDS: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12,
  fifteen: 15, eighteen: 18, twenty: 20, 'twenty-four': 24, thirty: 30, 'thirty-six': 36, sixty: 60, ninety: 90,
};

/** Uppercase letters and digits only, for model and serial comparisons ("O-235-L2C" → "O235L2C"). */
const alnum = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, '');

/**
 * Full model names written in the AD, including the abbreviated forms FAA uses in lists and tables:
 * "IO-470-D, -E, and -G" and "O-540........  -J1A5D, -J1B5D, -" (suffix wrapped onto the next line).
 * Returned as alnum strings ("IO470E").
 */
export function modelsIn(adText: string): Set<string> {
  const out = new Set<string>();
  const tokens = adText.replace(/-[ \t]*\n\s*/g, '-').split(/[\s,;:.()]+/);
  let base: string | null = null;
  for (const t of tokens) {
    const b = /^([A-Z]{1,8}-\d{2,4}[A-Z]?)(-[A-Z0-9]+)?$/.exec(t);
    if (b) {
      base = b[1]!;
      out.add(alnum(t));
      continue;
    }
    if (base && /^-[A-Z0-9]{1,8}$/.test(t)) out.add(alnum(base + t));
  }
  return out;
}

/** Numbers written in the quote: "1,500" → 1500, "12.5" → 12.5, "twelve" → 12. */
export function numbersIn(quote: string): number[] {
  const n = normalizeText(quote);
  const digits = [...n.matchAll(/\d[\d,]*(?:\.\d+)?/g)].map((m) => Number(m[0].replace(/,/g, '')));
  const words = [...n.matchAll(/[a-z]+(?:-[a-z]+)?/g)].map((m) => WORDS[m[0]]).filter((x): x is number => x !== undefined);
  return [...digits, ...words];
}

function dateIn(quote: string, iso: string): boolean {
  const [y, m, d] = iso.split('-').map(Number) as [number, number, number];
  const n = normalizeText(quote);
  return n.includes(iso) || n.includes(`${MONTHS[m - 1]} ${d}, ${y}`) || n.includes(`${m}/${d}/${y}`) || n.includes(`${MONTHS[m - 1]} ${d} ${y}`);
}

function serialsMissing(v: { ranges?: { from: string; to: string }[]; list?: string[] }, quote: string): string[] {
  const q = alnum(quote);
  const want = [...(v.ranges ?? []).flatMap((r) => [r.from, r.to]), ...(v.list ?? [])];
  return want.filter((s) => !q.includes(alnum(s)));
}

function logicProblem(logic: string, count: number, quote: string): string | null {
  if (count < 2) return null;
  const n = normalizeText(quote);
  const saysLater = /\b(later|latest)\b/.test(n);
  if (logic === 'later' && !saysLater) return 'Value says "whichever is later", but the quote does not.';
  if (logic === 'first' && saysLater && !/\b(first|earlier|earliest|sooner)\b/.test(n)) return 'Value says "whichever occurs first", but the quote says later.';
  return null;
}

type T = { kind: string; hours?: number; months?: number; days?: number; date?: string };

/**
 * Why the value is not supported by its quote, or null if it is. Models are the one exception that may be found
 * elsewhere in the AD (`adText`): long model lists live in tables, and the quote then says "listed in Table 1".
 * A model that appears nowhere in the AD is still a failure.
 */
export function valueProblem(path: string, value: unknown, quote: string, adText = '', ctx: { hasConditionsNote?: boolean } = {}): string | null {
  const field = path.replace(/^.*\./, '');
  const nums = numbersIn(quote);
  const missingNumber = (x: number, unit: string) => (nums.includes(x) ? null : `${x} ${unit} does not appear in the quote.`);

  if (path === 'adNumber') return normalizeText(quote).includes(String(value)) ? null : `AD number ${String(value)} does not appear in the quote.`;
  if (path === 'effectiveDate') return dateIn(quote, String(value)) ? null : `The date ${String(value)} does not appear in the quote.`;
  if (field === 'make') {
    const words = String(value).split(/\s+/).filter((w) => w.length >= 3);
    return words.some((w) => normalizeText(quote).includes(w.toLowerCase())) ? null : `Make "${String(value)}" does not appear in the quote.`;
  }
  if (field === 'models') {
    // Wildcards broaden applicability, so they need support: the quote says "all"/"series", or the entry has a
    // conditionsNote (the engine then answers 'unknown' and a person confirms), or the quote names the model family.
    const models = value as string[];
    const nq = normalizeText(quote);
    const saysAll = /\b(all|series)\b/.test(nq);
    if (!saysAll && !ctx.hasConditionsNote) {
      if (models.includes('*')) return 'Value says all models, but the quote does not say "all" and there is no conditions note.';
      const unsupported = models.filter((m) => m.length > 1 && m.endsWith('*')).filter((m) => !new RegExp(`(^|[^A-Z0-9-])${m.slice(0, -1).replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')}($|[^A-Z0-9-])`, 'i').test(quote));
      if (unsupported.length) return `Wildcard model${unsupported.length > 1 ? 's' : ''} ${unsupported.join(', ')} not supported by the quote; list the exact models, or quote the "series" wording.`;
    }
    const missing = (value as string[])
      .map((m) => m.replace(/\*$/, ''))
      .filter((m) => m !== '' && !m.includes('(')) // "all models" and Hartzell "( )" patterns are checked by a human
      .filter((m) => !alnum(quote).includes(alnum(m)) && !alnum(adText).includes(alnum(m)) && !modelsIn(adText).has(alnum(m)));
    return missing.length ? `Model${missing.length > 1 ? 's' : ''} ${missing.join(', ')} not in the AD text.` : null;
  }
  if (field === 'serials' || field === 'excludes') {
    const v = value as { allSerials?: boolean; ranges?: { from: string; to: string }[]; list?: string[]; suffixIn?: string[] };
    const nq = normalizeText(quote);
    // "All serials" must be said ("all/any serial number"), or be a suffix-only filter that the quote describes.
    if (v.allSerials && !/\b(all|any) (serial|s\/n)/.test(nq) && !(v.suffixIn && /suffix/.test(nq))) return 'Value says all serial numbers, but the quote does not.';
    if (field === 'serials' && !v.allSerials && !(v.ranges ?? []).length && !(v.list ?? []).length) {
      return 'This serial filter matches no serial number. If the AD covers every serial (optionally only some suffixes), set allSerials to true.';
    }
    const missing = serialsMissing(v, quote);
    return missing.length ? `Serial${missing.length > 1 ? 's' : ''} ${missing.join(', ')} not in the quote.` : null;
  }
  if (field === 'initial') {
    const v = value as { thresholds: T[]; logic: string };
    for (const t of v.thresholds) {
      const p =
        t.kind === 'hoursAfterEffective' || t.kind === 'componentTotalHours' ? missingNumber(t.hours!, 'hours')
        : t.kind === 'monthsAfterEffective' ? missingNumber(t.months!, 'months')
        : t.kind === 'daysAfterEffective' ? missingNumber(t.days!, 'days')
        : t.kind === 'calendarDate' ? (dateIn(quote, t.date!) ? null : `The date ${t.date} does not appear in the quote.`)
        : t.kind === 'nextAnnual' ? (/annual/.test(normalizeText(quote)) ? null : 'Value says "next annual inspection", but the quote does not.')
        : t.kind === 'beforeFurtherFlight' ? (/before (further|next) flight/.test(normalizeText(quote)) ? null : 'Value says "before further flight", but the quote does not.')
        : null;
      if (p) return p;
    }
    return logicProblem(v.logic, v.thresholds.length, quote);
  }
  if (field === 'repeat') {
    const v = value as { hours?: number; months?: number; event?: string; logic: string };
    if (v.hours !== undefined && missingNumber(v.hours, 'hours')) return missingNumber(v.hours, 'hours');
    if (v.months !== undefined && missingNumber(v.months, 'months')) return missingNumber(v.months, 'months');
    const count = [v.hours, v.months, v.event].filter((x) => x !== undefined).length;
    return logicProblem(v.logic, count, quote);
  }
  return null; // free-text fields (description, notes, conditions): finding the quote is enough
}

/**
 * Where a quote is in the AD, preferring the regulatory text over the preamble: FAA preambles often repeat the
 * rule's sentences ("Within every 100 operating hours TIS…") in their discussion before the AD itself.
 */
export function locateInAd(adText: string, quote: string): { start: number; end: number } | null {
  const body = adSections(adText);
  if (body.foundBody) {
    const part = body.parts[body.parts.length - 1]!;
    const inBody = locateQuote(adText.slice(part.start), quote);
    if (inBody) return { start: inBody.start + part.start, end: inBody.end + part.start };
  }
  return locateQuote(adText, quote);
}

export function groundingReport(rule: Rule, adText: string): FieldVerification[] {
  return groundedLeaves(rule).map(({ path, value, quote, source }) => {
    const span = quote ? locateInAd(adText, quote) : null;
    if (source === 'human') return { path, state: 'human', quote, quoteSpan: span, reason: null };
    if (!quote) return { path, state: 'failed', quote, quoteSpan: null, reason: 'No quote from the AD text.' };
    if (!span) return { path, state: 'failed', quote, quoteSpan: null, reason: 'Quote not found in the AD text.' };
    const app = /^applicability\[(\d+)\]\.models$/.exec(path);
    const problem = valueProblem(path, value, quote, adText, { hasConditionsNote: app ? Boolean(rule.applicability[Number(app[1])]?.conditionsNote) : false });
    return problem ? { path, state: 'failed', quote, quoteSpan: span, reason: problem } : { path, state: 'verified', quote, quoteSpan: span, reason: null };
  });
}
