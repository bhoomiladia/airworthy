/**
 * Required test 10: real AD fixtures. ONLY targets a team member has verified (`verifiedBy` set) are tested.
 * Unverified drafts are skipped on purpose — see `npm run fixtures:check` for a draft-only sanity check.
 *
 * For each verified target: the rule parses against the DSL, every quote is grounded in the raw AD text,
 * and any `cases` ({ component, expected }) match as the team expects.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { matches } from '../src/applicability';
import { parseRule } from '../src/dsl';
import type { EngineComponent } from '../src/model';
import { locateQuote } from '../src/text';

type Target = {
  frDocumentNumber: string;
  verifiedBy: string | null;
  rule: unknown;
  cases?: { component: Omit<EngineComponent, 'id' | 'hoursAtBaseline' | 'baselineDate'>; expected: 'yes' | 'no' | 'unknown' }[];
};

const dir = join(__dirname, 'fixtures');
const targets: Target[] = readdirSync(join(dir, 'targets'))
  .filter((f) => f.endsWith('.json'))
  .map((f) => JSON.parse(readFileSync(join(dir, 'targets', f), 'utf8')) as Target);
const verified = targets.filter((t) => t.verifiedBy);

/** [path, quote] for every Grounded leaf. */
export function quotes(value: unknown, path = ''): [string, string | null][] {
  if (Array.isArray(value)) return value.flatMap((v, i) => quotes(v, `${path}[${i}]`));
  if (value && typeof value === 'object') {
    const o = value as Record<string, unknown>;
    if ('quote' in o && 'source' in o && 'value' in o) return [[path, o.quote as string | null]];
    return Object.entries(o).flatMap(([k, v]) => quotes(v, path ? `${path}.${k}` : k));
  }
  return [];
}

describe('verified AD fixtures', () => {
  it.skipIf(verified.length > 0)(`no verified targets yet (${targets.length} drafts awaiting team verification)`, () => {});

  for (const t of verified) {
    describe(`${t.frDocumentNumber} (verified by ${t.verifiedBy})`, () => {
      const adText = readFileSync(join(dir, 'raw', `${t.frDocumentNumber}.txt`), 'utf8');
      const parsed = parseRule(t.rule);

      it('parses against the DSL', () => expect(parsed.ok ? [] : parsed.issues).toEqual([]));

      it('grounds every quote in the AD text', () => {
        const missing = quotes(t.rule).filter(([, q]) => q !== null && !locateQuote(adText, q)).map(([p, q]) => `${p}: ${q}`);
        expect(missing).toEqual([]);
      });

      for (const [i, c] of (t.cases ?? []).entries()) {
        it(`case ${i + 1}: ${c.component.make} ${c.component.model} ${c.component.serial} → ${c.expected}`, () => {
          if (!parsed.ok) throw new Error('rule does not parse');
          expect(matches(parsed.rule, { ...c.component, id: `case-${i}`, hoursAtBaseline: 0, baselineDate: '2000-01-01' })).toBe(c.expected);
        });
      }
    });
  }
});
