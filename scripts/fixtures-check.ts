/**
 * Sanity check for DRAFT fixture targets (not part of the test suite, which only covers verified targets):
 * every target parses against the frozen DSL and every quote is grounded in its raw AD text.
 *   npm run fixtures:check
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseRule } from '../packages/engine/src/dsl';
import { locateQuote } from '../packages/engine/src/text';

const dir = join(import.meta.dirname, '..', 'packages', 'engine', 'test', 'fixtures');

function quotes(value: unknown, path = ''): [string, string | null][] {
  if (Array.isArray(value)) return value.flatMap((v, i) => quotes(v, `${path}[${i}]`));
  if (value && typeof value === 'object') {
    const o = value as Record<string, unknown>;
    if ('quote' in o && 'source' in o && 'value' in o) return [[path, o.quote as string | null]];
    return Object.entries(o).flatMap(([k, v]) => quotes(v, path ? `${path}.${k}` : k));
  }
  return [];
}

let problems = 0;
for (const f of readdirSync(join(dir, 'targets')).filter((x) => x.endsWith('.json')).sort()) {
  const t = JSON.parse(readFileSync(join(dir, 'targets', f), 'utf8'));
  const adText = readFileSync(join(dir, 'raw', `${t.frDocumentNumber}.txt`), 'utf8');
  const parsed = parseRule(t.rule);
  const ungrounded = quotes(t.rule).filter(([, q]) => q !== null && !locateQuote(adText, q));
  const issues = [...(parsed.ok ? [] : parsed.issues), ...ungrounded.map(([p]) => `ungrounded quote at ${p}`)];
  problems += issues.length;
  console.log(`${issues.length ? '✗' : '✓'} ${t.frDocumentNumber.padEnd(11)} ${t.verifiedBy ? `verified by ${t.verifiedBy}` : 'DRAFT (unverified)'}`);
  for (const i of issues) console.log(`    ${i}`);
}
process.exit(problems ? 1 : 0);
