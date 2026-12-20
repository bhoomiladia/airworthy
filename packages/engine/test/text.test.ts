import { describe, expect, it } from 'vitest';
import { locateQuote, normalizeText } from '../src/text';

describe('normalizeText', () => {
  it('collapses whitespace, lowercases, unifies quotes and dashes', () => {
    expect(normalizeText("  Within\n  50 ``hours''  \u2014 TIS ")).toBe('within 50 "hours" - tis');
  });
  it('joins line-wrap hyphenation', () => {
    expect(normalizeText('part number B-\n119-2')).toBe(normalizeText('part number B-119-2'));
  });
  it('drops Federal Register page markers', () => {
    expect(normalizeText('identified in paragraphs\n[[Page 15905]]\n(g)(1)')).toBe('identified in paragraphs (g)(1)');
  });
});

describe('locateQuote', () => {
  const ad = 'Header.\n    (g) Within 50 hours time-in-service (TIS) or 12 \nmonths after the effective date.';
  it('maps a normalized match back to original offsets', () => {
    const span = locateQuote(ad, 'within 50 hours time-in-service (TIS) or 12 months')!;
    expect(ad.slice(span.start, span.end)).toBe('Within 50 hours time-in-service (TIS) or 12 \nmonths');
  });
  it('returns null for an ungrounded quote', () => {
    expect(locateQuote(ad, 'within 100 hours')).toBeNull();
    expect(locateQuote(ad, '   ')).toBeNull();
  });
});
