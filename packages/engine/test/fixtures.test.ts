/**
 * Hand-verified AD fixtures: every target rule must parse against the DSL schema, and every
 * quote in it must be grounded in the raw AD text (after normalization).
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseRule } from '../src/dsl';
import { locateQuote } from '../src/text';

const dir = join(__dirname, 'fixtures');
const docs = readdirSync(join(dir, 'targets'))
  .filter((f) => f.endsWith('.json'))
  .map((f) => f.replace(/\.json$/, ''));

/** Collect [path, quote] for every Grounded leaf in a value. */
function quotes(value: unknown, path = ''): [string, string | null][] {
  if (Array.isArray(value)) return value.flatMap((v, i) => quotes(v, `${path}[${i}]`));
  if (value && typeof value === 'object') {
    const o = value as Record<string, unknown>;
    if ('quote' in o && 'source' in o && 'value' in o) return [[path, o.quote as string | null]];
    return Object.entries(o).flatMap(([k, v]) => quotes(v, path ? `${path}.${k}` : k));
  }
  return [];
}

describe('AD fixtures', () => {
  it('has at least 10 fixtures', () => expect(docs.length).toBeGreaterThanOrEqual(10));

  for (const doc of docs) {
    describe(doc, () => {
      const target = JSON.parse(readFileSync(join(dir, 'targets', `${doc}.json`), 'utf8'));
      const adText = readFileSync(join(dir, 'raw', `${doc}.txt`), 'utf8');

      it('parses against the DSL schema', () => {
        const r = parseRule(target.rule);
        expect(r.ok ? [] : r.issues).toEqual([]);
      });

      it('grounds every quote in the AD text', () => {
        const missing = quotes(target.rule)
          .filter(([, q]) => q !== null && locateQuote(adText, q) === null)
          .map(([p, q]) => `${p}: ${q}`);
        expect(missing).toEqual([]);
      });
    });
  }
});
