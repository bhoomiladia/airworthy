/**
 * Picks the parts of an AD that the LLM needs:
 *  - the document header (title block with "AD 2013-15-04", docket and amendment numbers), up to "AGENCY:";
 *  - the regulatory text itself (Effective Date, Affected ADs, Applicability, Unsafe Condition, Compliance,
 *    Required Actions, Credit for Previous Actions), without the preamble and without the administrative tail
 *    (special flight permits, AMOCs, related or additional information, incorporation by reference).
 * Matching is by heading text, not paragraph letter, because letters differ between ADs. Each part is a
 * contiguous substring of the AD text, so quotes taken from a part are quotes from the AD.
 */
const BODY_START = /^\d{4}-\d{2}-\d{2} [^\n]*Amendment 39-/m;
const BODY_START_FALLBACK = /^\s*(\([a-z]\)\s*)?Effective Date\b/im;
const TAIL_HEADING = /^[ \t]*(\([a-z]\)[ \t]*)?(Special Flight Permits?|Alternative Methods of Compliance|Related Information|Additional Information|Material Incorporated by Reference)\b[^\n]*$/im;
const HEADER_END = /^AGENCY:/m;
export const PART_SEPARATOR = '\n\n[…]\n\n';

export type Part = { start: number; end: number };
export type AdSections = { text: string; parts: Part[]; foundBody: boolean };

export function adSections(adText: string): AdSections {
  const m = BODY_START.exec(adText) ?? BODY_START_FALLBACK.exec(adText);
  if (!m) return { text: adText, parts: [{ start: 0, end: adText.length }], foundBody: false };
  const start = m.index;
  const tail = TAIL_HEADING.exec(adText.slice(start));
  const end = tail ? start + tail.index : adText.length;
  const parts: Part[] = [];
  const header = HEADER_END.exec(adText);
  if (header && header.index < start && header.index < 4000) parts.push({ start: 0, end: header.index });
  parts.push({ start, end });
  return { text: parts.map((p) => adText.slice(p.start, p.end).trim()).join(PART_SEPARATOR), parts, foundBody: true };
}
