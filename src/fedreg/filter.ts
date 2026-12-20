/**
 * Which Federal Register search results are importable ADs?
 *
 * The `conditions[term]` search is noisy, and even `conditions[type][]=RULE` lets through documents that are
 * not new ADs. Observed values (FAA, 2026-12-20):
 *   type   "Rule" | "Proposed Rule" | "Correction"
 *   action "Final rule." | "Final rule; request for comments." (an immediately adopted AD: KEEP)
 *          "Final rule; correction." | "Notice of proposed rulemaking (NPRM)." | "Final rule; withdrawal."
 */
export type FrDocument = {
  document_number: string;
  title: string;
  type: string;
  action?: string | null;
  publication_date: string;
  effective_on?: string | null;
  correction_of?: string | null;
};

export type Exclusion = 'not_ad' | 'proposed_rule' | 'correction' | 'withdrawal' | 'not_final_rule';

export function classifyFrDocument(doc: FrDocument): Exclusion | null {
  const action = doc.action ?? '';
  if (!/^Airworthiness Directives\b/i.test(doc.title.trim())) return 'not_ad';
  if (doc.type === 'Proposed Rule' || /proposed rulemaking|\bNPRM\b|supplemental notice/i.test(action)) return 'proposed_rule';
  if (doc.type === 'Correction' || doc.correction_of || /\bcorrect(ion|ing)\b/i.test(action) || /;\s*correction\s*$/i.test(doc.title)) return 'correction';
  if (/\bwithdraw(al|n)?\b|\brescission\b|\bremoval\b/i.test(action)) return 'withdrawal';
  if (doc.type !== 'Rule') return 'not_final_rule';
  return null;
}

export function isImportableAd(doc: FrDocument): boolean {
  return classifyFrDocument(doc) === null;
}
