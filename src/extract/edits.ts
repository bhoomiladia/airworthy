/**
 * Human edits to a rule: every Grounded leaf whose value or quote differs from the previous version becomes
 * source "human" (shown as "Human" on the review screen and not re-checked by the verifier). Unchanged leaves keep
 * their previous source, whatever the client sent.
 */
import type { Rule } from '../../packages/engine/src';
import { groundedLeaves } from './verify';

export function markHumanEdits(previous: Rule | null, next: Rule): Rule {
  const before = new Map(groundedLeaves(previous ?? {}).map((l) => [l.path, l]));
  const walk = (v: unknown, path: string): unknown => {
    if (Array.isArray(v)) return v.map((x, i) => walk(x, `${path}[${i}]`));
    if (v && typeof v === 'object') {
      const o = v as Record<string, unknown>;
      if ('value' in o && 'quote' in o && 'source' in o) {
        const old = before.get(path);
        const same = old !== undefined && JSON.stringify(old.value) === JSON.stringify(o.value) && old.quote === (o.quote ?? null);
        return { ...o, source: same ? old.source : 'human' };
      }
      return Object.fromEntries(Object.entries(o).map(([k, x]) => [k, walk(x, path ? `${path}.${k}` : k)]));
    }
    return v;
  };
  return walk(next, '') as Rule;
}
