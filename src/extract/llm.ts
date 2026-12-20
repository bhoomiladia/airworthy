/**
 * Calling the model and reading its answer. The chat function is injected (Forge `chat` in production,
 * a fake in tests). Quota and rate-limit errors are retryable; everything else is an extraction failure.
 */
import type { ChatMessage } from './prompt';

export type ChatRequest = { model: string; messages: ChatMessage[]; max_completion_tokens?: number };
export type ChatResponse = {
  choices?: { finish_reason?: string; message?: { content?: string | { type?: string; text?: string }[] } }[];
  usage?: { input_tokens?: number; output_tokens?: number };
};
export type ChatFn = (req: ChatRequest) => Promise<ChatResponse>;

export class RetryableLlmError extends Error {}

/** Text of the first choice; Forge returns either a string or an array of text parts. */
export function responseText(res: ChatResponse): string {
  const c = res.choices?.[0]?.message?.content;
  if (typeof c === 'string') return c;
  if (Array.isArray(c)) return c.map((p) => (typeof p?.text === 'string' ? p.text : '')).join('');
  return '';
}

/** The JSON object in a model answer, tolerating code fences or stray prose around it. */
export function parseJsonObject(text: string): unknown {
  const unfenced = text.replace(/^\s*```(?:json)?\s*/i, '').replace(/\s*```\s*$/, '');
  try {
    return JSON.parse(unfenced);
  } catch {
    const a = unfenced.indexOf('{');
    const b = unfenced.lastIndexOf('}');
    if (a >= 0 && b > a) return JSON.parse(unfenced.slice(a, b + 1));
    throw new Error('The model did not return a JSON object.');
  }
}

/** Whatever the model wrote in "source", every leaf it produced is LLM output. */
export function markAsLlm(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(markAsLlm);
  if (value && typeof value === 'object') {
    const o = value as Record<string, unknown>;
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(o)) out[k] = markAsLlm(v);
    if ('value' in o && 'quote' in o) out.source = 'llm';
    return out;
  }
  return value;
}

export function isRetryable(e: unknown): boolean {
  const text = `${e instanceof Error ? e.message : String(e)} ${JSON.stringify((e as { context?: unknown })?.context ?? '')}`;
  return /\b429\b|RATE_LIMIT|QUOTA|TOKEN_LIMIT|too many requests/i.test(text);
}
