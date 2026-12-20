/**
 * Quote grounding helpers (pure). Used by the extraction verifier and by the fixture tests.
 *
 * Both the AD text and a quote are normalized the same way before comparison:
 *  - Federal Register page markers ("[[Page 37793]]") are dropped,
 *  - typographic quotes (`` '' “ ” ‘ ’) become plain ones, en/em dashes become "-",
 *  - line-wrap hyphenation "B- 119-2" becomes "B-119-2",
 *  - runs of whitespace collapse to one space, and everything is lowercased.
 * `locateQuote` maps a match back to character offsets in the ORIGINAL text, for highlighting.
 */

type Normalized = { text: string; map: number[] }; // map[i] = index in original of normalized char i

const PAGE_MARKER = /\[\[Page \d+\]\]/g;

export function normalizeWithMap(original: string): Normalized {
  // Blank out page markers (keep length so offsets stay valid).
  const src = original.replace(PAGE_MARKER, (m) => ' '.repeat(m.length));
  const out: string[] = [];
  const map: number[] = [];
  const push = (ch: string, at: number) => {
    out.push(ch);
    map.push(at);
  };

  for (let i = 0; i < src.length; i++) {
    let ch = src[i]!;
    // Two-character TeX-style quotes used by the Federal Register text: `` and ''
    if ((ch === '`' && src[i + 1] === '`') || (ch === "'" && src[i + 1] === "'")) {
      push('"', i);
      i++;
      continue;
    }
    if (ch === '\u201c' || ch === '\u201d') ch = '"';
    else if (ch === '\u2018' || ch === '\u2019' || ch === '`') ch = "'";
    else if (ch === '\u2013' || ch === '\u2014' || ch === '\u2012' || ch === '\u2212') ch = '-';

    if (/\s/.test(ch)) {
      const prev = out[out.length - 1];
      if (prev === undefined || prev === ' ') continue;
      // Line-wrap hyphenation: "word- word" → "word-word"
      if (prev === '-' && /[a-z0-9]/i.test(out[out.length - 2] ?? '')) {
        let j = i;
        while (j < src.length && /\s/.test(src[j]!)) j++;
        if (/[a-z0-9(]/i.test(src[j] ?? '')) {
          i = j - 1;
          continue;
        }
      }
      push(' ', i);
      continue;
    }
    push(ch.toLowerCase(), i);
  }
  while (out[out.length - 1] === ' ') {
    out.pop();
    map.pop();
  }
  return { text: out.join(''), map };
}

export function normalizeText(s: string): string {
  return normalizeWithMap(s).text;
}

/** Character span in the original text, end exclusive. */
export type Span = { start: number; end: number };

/** Find `quote` inside `adText` after normalization. Returns the span in the original adText, or null. */
export function locateQuote(adText: string, quote: string): Span | null {
  const q = normalizeText(quote);
  if (q.length === 0) return null;
  const n = normalizeWithMap(adText);
  const at = n.text.indexOf(q);
  if (at < 0) return null;
  const start = n.map[at]!;
  const end = n.map[at + q.length - 1]! + 1;
  return { start, end };
}
