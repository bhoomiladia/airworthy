// Engine purity is enforced, not just promised: no Forge, no network, no clock in packages/engine/src.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const src = join(__dirname, '..', 'src');
const FORBIDDEN: [RegExp, string][] = [
  [/@forge\//, 'Forge import'],
  [/\bnew Date\s*\(/, 'new Date()'],
  [/\bDate\.now\s*\(/, 'Date.now()'],
  [/\bfetch\s*\(/, 'network fetch'],
  [/from ['"]node:/, 'Node built-in import'],
  [/\bMath\.random\s*\(/, 'randomness'],
];

describe('engine purity', () => {
  for (const file of readdirSync(src).filter((f) => f.endsWith('.ts'))) {
    it(`${file} has no clock, network, randomness or platform imports`, () => {
      const text = readFileSync(join(src, file), 'utf8');
      expect(FORBIDDEN.filter(([re]) => re.test(text)).map(([, what]) => what)).toEqual([]);
    });
  }
});
