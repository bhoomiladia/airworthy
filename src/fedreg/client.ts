/**
 * Federal Register API client (https://www.federalregister.gov/developers/documentation/api/v1).
 * The only egress host is www.federalregister.gov. Data is US public domain.
 * `fetchFn` is injected so the client can be tested without Forge.
 */
import { classifyFrDocument, type Exclusion, type FrDocument } from './filter';
import { frHtmlToText } from './text';

export const FEDREG_HOST = 'www.federalregister.gov';
const FIELDS = ['document_number', 'title', 'type', 'action', 'publication_date', 'effective_on', 'correction_of', 'raw_text_url'];

export type FetchFn = (url: string) => Promise<{ ok: boolean; status: number; json(): Promise<unknown>; text(): Promise<string> }>;

export function searchUrl(make: string, perPage = 50): string {
  const p = new URLSearchParams();
  p.append('conditions[agencies][]', 'federal-aviation-administration');
  p.append('conditions[type][]', 'RULE');
  p.append('conditions[term]', `${make} airworthiness directives`);
  p.append('order', 'newest');
  p.append('per_page', String(perPage));
  for (const f of FIELDS) p.append('fields[]', f);
  return `https://${FEDREG_HOST}/api/v1/documents.json?${p}`;
}

export type FedRegSearchHit = FrDocument & { raw_text_url?: string | null };

/** Search, then keep only importable ADs (no non-AD rules, proposed rules, corrections or withdrawals). */
export async function searchAds(fetchFn: FetchFn, make: string, limit = 20): Promise<FedRegSearchHit[]> {
  const res = await fetchFn(searchUrl(make));
  if (!res.ok) throw new Error(`Federal Register search failed: HTTP ${res.status}`);
  const body = (await res.json()) as { results?: FedRegSearchHit[] };
  return (body.results ?? []).filter((d) => classifyFrDocument(d) === null).slice(0, limit);
}

export type FrDocumentMeta = FrDocument & { raw_text_url?: string | null };

/** Metadata and full text of one Federal Register document. The text must come from the Federal Register host. */
export async function fetchDocument(fetchFn: FetchFn, documentNumber: string): Promise<{ meta: FrDocumentMeta; text: string }> {
  const p = new URLSearchParams();
  for (const f of FIELDS) p.append('fields[]', f);
  const res = await fetchFn(`https://${FEDREG_HOST}/api/v1/documents/${encodeURIComponent(documentNumber)}.json?${p}`);
  if (res.status === 404) throw new FedRegError('NOT_FOUND', `No Federal Register document ${documentNumber}.`);
  if (!res.ok) throw new FedRegError('UNAVAILABLE', `Federal Register returned HTTP ${res.status}.`);
  const meta = (await res.json()) as FrDocumentMeta;
  const why = classifyFrDocument(meta);
  if (why) throw new FedRegError('VALIDATION', `${documentNumber} is ${EXCLUSION_TEXT[why]}, not an importable AD. Import the AD itself, or paste its text.`);
  const url = meta.raw_text_url ? new URL(meta.raw_text_url) : null;
  if (!url || url.hostname !== FEDREG_HOST) throw new FedRegError('VALIDATION', `The full text of ${documentNumber} is not on ${FEDREG_HOST}. Paste the AD text instead.`);
  const page = await fetchFn(url.toString());
  if (!page.ok) throw new FedRegError('UNAVAILABLE', `Federal Register returned HTTP ${page.status} for the full text.`);
  return { meta, text: frHtmlToText(await page.text()) };
}

const EXCLUSION_TEXT: Record<Exclusion, string> = {
  not_ad: 'not an airworthiness directive',
  proposed_rule: 'a proposed rule',
  correction: 'a correction to an existing AD',
  withdrawal: 'a withdrawal or rescission',
  not_final_rule: 'not a final rule',
};

export class FedRegError extends Error {
  constructor(readonly code: 'NOT_FOUND' | 'VALIDATION' | 'UNAVAILABLE', message: string) {
    super(message);
  }
}
