/**
 * Bundles the worked examples for the extraction prompt into src/extract/examples.generated.json:
 * the AD sections the LLM would see, and the fixture target rule as the expected answer (source "llm").
 *   npm run prompt:examples   (re-run after a team member verifies or edits one of these targets)
 * The first two are used; the last two replace them when the AD being extracted is one of the first two.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { adSections } from '../src/extract/sections';

export const PROMPT_EXAMPLES = ['2010-3113', '2024-25365', 'E8-14312', '2013-17664'];
const root = join(import.meta.dirname, '..');
const dir = join(root, 'packages', 'engine', 'test', 'fixtures');

const examples = PROMPT_EXAMPLES.map((doc) => {
  const target = JSON.parse(readFileSync(join(dir, 'targets', `${doc}.json`), 'utf8'));
  const sections = adSections(readFileSync(join(dir, 'raw', `${doc}.txt`), 'utf8')).text;
  const rule = JSON.parse(JSON.stringify(target.rule).replace(/"source":"human"/g, '"source":"llm"'));
  return { frDocumentNumber: doc, adNumber: target.rule.adNumber.value as string, verifiedBy: target.verifiedBy ?? null, sections, rule };
});
writeFileSync(join(root, 'src', 'extract', 'examples.generated.json'), JSON.stringify(examples) + '\n');
console.log(`Wrote ${examples.length} prompt examples: ${examples.map((e) => `${e.frDocumentNumber} (AD ${e.adNumber}${e.verifiedBy ? '' : ', DRAFT'})`).join(', ')}`);
