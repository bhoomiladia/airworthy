/**
 * Quote verifier, part 1 (M2): locate every Grounded leaf's quote in the AD text.
 * M3 adds value-consistency checks (numbers and serial endpoints must appear in the quote).
 */
import { locateQuote, type Rule } from '../../packages/engine/src';
import type { FieldVerification } from '../../shared/contract';

type Leaf = { path: string; quote: string | null; source: 'llm' | 'human' };

/** Every Grounded leaf in a rule, with a JSON path like "actions[0].repeat". */
export function groundedLeaves(value: unknown, path = ''): Leaf[] {
  if (Array.isArray(value)) return value.flatMap((v, i) => groundedLeaves(v, `${path}[${i}]`));
  if (value && typeof value === 'object') {
    const o = value as Record<string, unknown>;
    if ('quote' in o && 'source' in o && 'value' in o) return [{ path, quote: (o.quote as string | null) ?? null, source: o.source as Leaf['source'] }];
    return Object.entries(o).flatMap(([k, v]) => groundedLeaves(v, path ? `${path}.${k}` : k));
  }
  return [];
}

export function groundingReport(rule: Rule, adText: string): FieldVerification[] {
  return groundedLeaves(rule).map(({ path, quote, source }) => {
    const span = quote ? locateQuote(adText, quote) : null;
    if (source === 'human') return { path, state: 'human', quote, quoteSpan: span, reason: null };
    if (!quote) return { path, state: 'failed', quote, quoteSpan: null, reason: 'No quote from the AD text.' };
    if (!span) return { path, state: 'failed', quote, quoteSpan: null, reason: 'Quote not found in the AD text.' };
    return { path, state: 'verified', quote, quoteSpan: span, reason: null };
  });
}
