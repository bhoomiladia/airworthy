import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { locateQuote } from '../../packages/engine/src';
import { groundedLeaves } from './verify';
import { adSections, PART_SEPARATOR } from './sections';

const dir = join(__dirname, '../../packages/engine/test/fixtures');
const docs = readdirSync(join(dir, 'targets')).filter((f) => f.endsWith('.json')).map((f) => f.replace(/\.json$/, ''));

describe('adSections', () => {
  it.each(docs)('%s: keeps every quote of the target rule and drops the preamble and tail', (doc) => {
    const text = readFileSync(join(dir, 'raw', `${doc}.txt`), 'utf8');
    const target = JSON.parse(readFileSync(join(dir, 'targets', `${doc}.json`), 'utf8')) as { rule: unknown };
    const s = adSections(text);
    expect(s.foundBody).toBe(true);
    for (const part of s.text.split(PART_SEPARATOR)) expect(text).toContain(part);
    expect(s.text.length).toBeLessThan(text.length * 0.7);
    expect(s.text).not.toMatch(/Material Incorporated by Reference\s*\n\s*\([a-z]\)/);
    const missing = groundedLeaves(target.rule).filter((l) => l.quote && !locateQuote(s.text, l.quote)).map((l) => l.path);
    expect(missing).toEqual([]);
  });
  it('falls back to the whole text when it is a pasted fragment', () => {
    expect(adSections('Some pasted text.')).toMatchObject({ text: 'Some pasted text.', foundBody: false });
  });
});
