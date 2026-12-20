/**
 * Federal Register API client (https://www.federalregister.gov/developers/documentation/api/v1).
 * The only egress host is www.federalregister.gov. Data is US public domain.
 * `fetchFn` is injected so the client can be tested without Forge.
 */
import { classifyFrDocument, type FrDocument } from './filter';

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
