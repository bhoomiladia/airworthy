import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { decodeEntities, frHtmlToText } from './text';

const dir = join(__dirname, '../../packages/engine/test/fixtures');

describe('frHtmlToText', () => {
  const docs = readdirSync(join(dir, 'html')).map((f) => f.replace(/\.html$/, ''));
  it.each(docs)('reproduces the hand-cleaned fixture text for %s', (doc) => {
    const html = readFileSync(join(dir, 'html', `${doc}.html`), 'utf8');
    const raw = readFileSync(join(dir, 'raw', `${doc}.txt`), 'utf8');
    expect(frHtmlToText(html).trimEnd()).toBe(raw.trimEnd());
  });
  it('decodes entities and drops NUL bytes and tags', () => {
    expect(decodeEntities('A&amp;B &#167; &#x41; &nbsp;&#160;')).toBe('A&B § A \u00a0\u00a0');
    expect(frHtmlToText('<pre>a\u0000b <a href="x">c</a>\n\n\n\nd</pre>')).toBe('ab c\n\nd\n');
  });
});
