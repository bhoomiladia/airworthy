/**
 * Bundles the AD text and target rules used by the demo seed into src/demo/assets.generated.json,
 * because the Forge bundler can import JSON but not .txt files.
 *   npm run demo:assets   (re-run after editing a seeded fixture target)
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export const SEEDED_FIXTURES = ['2010-3113', '2026-22785'];
const root = join(import.meta.dirname, '..');
const dir = join(root, 'packages', 'engine', 'test', 'fixtures');

const assets = SEEDED_FIXTURES.map((doc) => {
  const target = JSON.parse(readFileSync(join(dir, 'targets', `${doc}.json`), 'utf8'));
  const rawText = readFileSync(join(dir, 'raw', `${doc}.txt`), 'utf8');
  const title = /Airworthiness Directives;[^\n]*(?:\n[^\n[]+)?/.exec(rawText)?.[0].replace(/\s+/g, ' ').trim() ?? null;
  return { frDocumentNumber: doc, title, verifiedBy: target.verifiedBy ?? null, rule: target.rule, rawText };
});
writeFileSync(join(root, 'src', 'demo', 'assets.generated.json'), JSON.stringify(assets, null, 1) + '\n');
console.log(`Wrote ${assets.length} demo ADs: ${assets.map((a) => `${a.frDocumentNumber} (${a.title})`).join(', ')}`);
