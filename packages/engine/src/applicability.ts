/**
 * Does a rule apply to a component? 'yes' | 'no' | 'unknown'.
 * 'unknown' whenever the AD depends on something the engine cannot check (conditionsNote, unparseable serials);
 * a human resolves it with an applicability decision.
 */
import type { Applicability, Rule } from './dsl';
import type { EngineComponent } from './model';
import { serialExcluded, serialMatches, type Tri } from './serial';

/** Canonical makes; a make string containing one of these words normalizes to it. */
const CANONICAL_MAKES = ['LYCOMING', 'CONTINENTAL', 'HARTZELL', 'MCCAULEY', 'CESSNA', 'PIPER', 'BEECH', 'MOONEY', 'CIRRUS', 'DIAMOND', 'SENSENICH', 'SLICK', 'BENDIX'];
const ALIASES: Record<string, string> = { 'TEXTRON AVIATION': 'CESSNA', BEECHCRAFT: 'BEECH', CHAMPION: 'SLICK' };

export function normalizeMake(make: string): string {
  const s = make.toUpperCase().replace(/[^A-Z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
  const words = s.split(' ');
  const canonical = CANONICAL_MAKES.find((m) => words.includes(m));
  if (canonical) return canonical;
  for (const [alias, to] of Object.entries(ALIASES)) if (s.includes(alias)) return to;
  return s;
}

export function normalizeModel(model: string): string {
  return model
    .toUpperCase()
    .trim()
    .replace(/^MODEL\s+/, '')
    .replace(/\s*-\s*/g, '-')
    .replace(/\s+/g, ' ');
}

/**
 * Hartzell-style designations: "( )" or "()" = optional letters/digits, "(K,R)" = one of K or R.
 * Matched against the hub part of the model (before any "/"), anchored at the start, trailing variants allowed.
 */
function patternToRegex(pattern: string): RegExp {
  let re = '';
  for (const token of pattern.match(/\([^)]*\)|[^(]+/g) ?? []) {
    if (token.startsWith('(')) {
      const inner = token.slice(1, -1).trim();
      re += inner === '' ? '[A-Z0-9]*' : `(?:${inner.split(',').map((x) => escape(x.trim())).join('|')})`;
    } else {
      re += escape(token);
    }
  }
  return new RegExp(`^${re}[A-Z0-9]*$`);
}

function escape(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function modelMatches(pattern: string, model: string): boolean {
  const p = normalizeModel(pattern);
  const m = normalizeModel(model);
  if (p === '*') return true;
  if (p.includes('(')) return patternToRegex(p).test(m.split('/')[0]!);
  // Trailing "*" = series prefix: "O-320*" matches O-320, O-320-E2D; "1A103/TCM*" matches 1A103/TCM6958.
  if (p.endsWith('*')) return m.startsWith(p.slice(0, -1));
  return m === p || m.split('/')[0] === p;
}

export type MatchDetail = { result: Tri; reason: string };

export function matchEntry(a: Applicability, c: EngineComponent): MatchDetail {
  if (a.componentKind !== c.kind) return { result: 'no', reason: `applies to ${a.componentKind}s` };
  if (normalizeMake(a.make.value) !== normalizeMake(c.make)) return { result: 'no', reason: `applies to ${a.make.value}` };
  if (!a.models.value.some((p) => modelMatches(p, c.model))) return { result: 'no', reason: `model ${c.model} not listed` };

  let result: Tri = 'yes';
  let reason = 'make, model and serial match';
  if (a.serials) {
    const s = serialMatches(c.serial, a.serials.value);
    if (s === 'no') return { result: 'no', reason: `serial ${c.serial} outside the affected serials` };
    if (s === 'unknown') [result, reason] = ['unknown', `serial ${c.serial} could not be compared with the affected serials`];
  }
  if (a.excludes) {
    const e = serialExcluded(c.serial, a.excludes.value);
    if (e === 'yes') return { result: 'no', reason: `serial ${c.serial} is excluded` };
    if (e === 'unknown') [result, reason] = ['unknown', `serial ${c.serial} could not be compared with the excluded serials`];
  }
  if (result === 'yes' && a.conditionsNote) [result, reason] = ['unknown', a.conditionsNote.value];
  return { result, reason };
}

/** Best match over the rule's applicability entries: any 'yes' wins, then 'unknown', else 'no'. */
export function matchDetail(rule: Rule, c: EngineComponent): MatchDetail {
  const details = rule.applicability.map((a) => matchEntry(a, c));
  return details.find((d) => d.result === 'yes') ?? details.find((d) => d.result === 'unknown') ?? details[0]!;
}

export function matches(rule: Rule, c: EngineComponent): Tri {
  return matchDetail(rule, c).result;
}
