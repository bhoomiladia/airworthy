/**
 * Serial numbers. Comparison form: uppercase, spaces and dashes removed.
 * Parsed form: PREFIX letters, NUMBER digits, SUFFIX letters ("AU12345B" → AU / 12345 / B).
 * Anything the engine can't parse is 'unknown', never a silent 'no'.
 */
import type { ExcludeFilter, SerialFilter, SerialRange } from './dsl';

export type Tri = 'yes' | 'no' | 'unknown';

export function normalizeSerial(s: string): string {
  return s.toUpperCase().replace(/[\s-]/g, '');
}

export type ParsedSerial = { prefix: string; number: number; suffix: string };

export function parseSerial(s: string): ParsedSerial | null {
  const m = /^([A-Z]*)(\d+)([A-Z]*)$/.exec(normalizeSerial(s));
  if (!m) return null;
  return { prefix: m[1]!, number: Number(m[2]), suffix: m[3]! };
}

export function serialInRange(serial: string, range: SerialRange): Tri {
  const s = parseSerial(serial);
  const from = parseSerial(range.from);
  const to = parseSerial(range.to);
  if (!s || !from || !to) return 'unknown';
  if (from.prefix !== to.prefix || from.suffix !== to.suffix) return 'unknown';
  if (s.prefix !== from.prefix || s.suffix !== from.suffix) return 'no';
  return s.number >= from.number && s.number <= to.number ? 'yes' : 'no';
}

function anyRange(serial: string, ranges: SerialRange[]): Tri {
  let result: Tri = 'no';
  for (const r of ranges) {
    const t = serialInRange(serial, r);
    if (t === 'yes') return 'yes';
    if (t === 'unknown') result = 'unknown';
  }
  return result;
}

/** Is the serial inside the AD's serial filter? */
export function serialMatches(serial: string, filter: SerialFilter): Tri {
  if (filter.suffixIn) {
    const p = parseSerial(serial);
    if (!p) return 'unknown';
    if (!filter.suffixIn.map((x) => x.toUpperCase()).includes(p.suffix)) return 'no';
  }
  if (filter.allSerials) return 'yes';
  const n = normalizeSerial(serial);
  if (filter.list.some((x) => normalizeSerial(x) === n)) return 'yes';
  return anyRange(serial, filter.ranges);
}

/** Is the serial excluded by the AD? */
export function serialExcluded(serial: string, ex: ExcludeFilter): Tri {
  const n = normalizeSerial(serial);
  if (ex.list.some((x) => normalizeSerial(x) === n)) return 'yes';
  return anyRange(serial, ex.ranges);
}
