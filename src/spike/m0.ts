/**
 * M0 go/no-go spikes. Each returns a plain object describing what happened,
 * so the Dev Console can show it. Removed or folded into real modules after M0.
 */
import { fetch } from '@forge/api';
import { chat } from '@forge/llm';

export const LLM_MODEL = 'claude-sonnet-5-5';

export async function spikeLlm(): Promise<Record<string, unknown>> {
  const started = Date.now();
  try {
    const res = await chat({
      model: LLM_MODEL,
      messages: [
        { role: 'system', content: 'Reply with JSON only.' },
        {
          role: 'user',
          content:
            'From this text, return {"hours": <number>, "quote": "<exact substring>"}: ' +
            '"Within 50 hours time-in-service (TIS) or 12 months after the effective date of this AD, whichever occurs first, perform an initial ECI."',
        },
      ],
    });
    return {
      ok: true,
      model: LLM_MODEL,
      ms: Date.now() - started,
      content: res.choices[0]?.message.content ?? null,
      usage: res.usage ?? null,
    };
  } catch (e) {
    return { ok: false, model: LLM_MODEL, ms: Date.now() - started, error: String(e) };
  }
}

export async function spikeFedReg(): Promise<Record<string, unknown>> {
  const started = Date.now();
  const params = new URLSearchParams();
  params.append('conditions[agencies][]', 'federal-aviation-administration');
  params.append('conditions[type][]', 'RULE');
  params.append('conditions[term]', 'Hartzell airworthiness directives');
  params.append('order', 'newest');
  params.append('per_page', '3');
  params.append('fields[]', 'document_number');
  params.append('fields[]', 'title');
  params.append('fields[]', 'raw_text_url');
  try {
    const res = await fetch(`https://www.federalregister.gov/api/v1/documents.json?${params}`);
    const body = (await res.json()) as { count?: number; results?: unknown[] };
    return { ok: res.ok, status: res.status, ms: Date.now() - started, count: body.count, sample: body.results };
  } catch (e) {
    return { ok: false, ms: Date.now() - started, error: String(e) };
  }
}
