/**
 * Extraction pipeline: AD text → LLM → JSON → zod → quote verifier → status.
 * Status rules (BACKEND.md §9.2):
 *  - LLM error → 'failed' (a person can still enter the rule by hand);
 *  - output that is not JSON or does not match the schema → 'needs_review' with the issues in `error`;
 *  - any failed field, conditionsNote, action condition or nextAnnual → 'needs_review';
 *  - fully verified → 'needs_review', or 'approved' when the autoApproveVerified setting is on.
 * Quota and rate-limit errors throw RetryableLlmError so the queue can try again later.
 */
import { parseRule, type Rule } from '../../packages/engine/src';
import type { CoverageWarning, FieldVerification, RuleStatus } from '../../shared/contract';
import { isRetryable, markAsLlm, parseJsonObject, responseText, RetryableLlmError, type ChatFn } from './llm';
import { buildMessages, LLM_MODEL } from './prompt';
import { coverageReport } from './coverage';
import { groundingReport } from './verify';

export type ExtractionInput = {
  adText: string;
  title?: string | null;
  frDocumentNumber?: string | null;
  /** Effective date from Federal Register metadata, when known: a cross-check on the extracted value. */
  knownEffectiveDate?: string | null;
  autoApproveVerified: boolean;
};

export type ExtractionResult = {
  status: RuleStatus;
  ruleJson: unknown | null;
  rule: Rule | null;
  verification: FieldVerification[];
  /** Values in the AD that no field uses (likely omissions). Empty when there is no valid rule. */
  coverage: CoverageWarning[];
  error: string | null;
  usage: { inputTokens: number | null; outputTokens: number | null };
  ms: number;
};

export function needsHuman(rule: Rule): string | null {
  if (rule.applicability.some((a) => a.conditionsNote)) return 'Applicability has conditions the engine cannot check.';
  if (rule.actions.some((a) => a.condition)) return 'An action applies only to some configurations.';
  if (rule.actions.some((a) => a.initial.value.thresholds.some((t) => t.kind === 'nextAnnual'))) return '"Next annual inspection" is approximated and needs confirmation.';
  return null;
}

export async function extractRule(input: ExtractionInput, chat: ChatFn, now: () => number = Date.now): Promise<ExtractionResult> {
  const started = now();
  const done = (r: Omit<ExtractionResult, 'ms' | 'usage'>, usage: ExtractionResult['usage'] = { inputTokens: null, outputTokens: null }): ExtractionResult => ({ ...r, usage, ms: now() - started });

  const messages = buildMessages(input.adText, input);
  const ask = async (msgs: typeof messages) => {
    const res = await chat({ model: LLM_MODEL, messages: msgs, max_completion_tokens: 8000 });
    return { text: responseText(res), finish: res.choices?.[0]?.finish_reason, usage: res.usage };
  };
  let usage: ExtractionResult['usage'] = { inputTokens: null, outputTokens: null };
  const addUsage = (u?: { input_tokens?: number; output_tokens?: number }) => {
    usage = { inputTokens: (usage.inputTokens ?? 0) + (u?.input_tokens ?? 0), outputTokens: (usage.outputTokens ?? 0) + (u?.output_tokens ?? 0) };
  };
  const llmError = (e: unknown) => {
    if (isRetryable(e)) throw new RetryableLlmError(e instanceof Error ? e.message : String(e));
    return done({ status: 'failed', ruleJson: null, rule: null, verification: [], coverage: [], error: `The LLM call failed: ${e instanceof Error ? e.message : String(e)}`.slice(0, 500) }, usage);
  };

  let answer;
  try {
    answer = await ask(messages);
    addUsage(answer.usage);
  } catch (e) {
    return llmError(e);
  }
  if (answer.finish === 'length') {
    return done({ status: 'needs_review', ruleJson: null, rule: null, verification: [], coverage: [], error: 'The model ran out of output space before finishing. Enter the rule by hand or retry.' }, usage);
  }

  // Parse and validate; on a JSON syntax error or a schema mismatch, make ONE repair call that quotes the problem.
  // (Both seen live on AD E9-11029: an unescaped character, then an action with no compliance time.)
  const check = (text: string): { ok: true; json: unknown; rule: Rule } | { ok: false; json: unknown | null; problem: string } => {
    let json: unknown;
    try {
      json = markAsLlm(parseJsonObject(text));
    } catch (e) {
      return { ok: false, json: null, problem: `That was not valid JSON (${e instanceof Error ? e.message : String(e)}).` };
    }
    const parsed = parseRule(json);
    return parsed.ok ? { ok: true, json, rule: parsed.rule } : { ok: false, json, problem: `That does not match the schema: ${parsed.issues.slice(0, 5).join('; ')}.` };
  };
  let result = check(answer.text);
  if (!result.ok) {
    try {
      const repair = await ask([...messages, { role: 'assistant', content: answer.text }, { role: 'user', content: `${result.problem} Return the corrected JSON object only. If a value is not in the text, follow the rules: null quote, or a conditionsNote.` }]);
      addUsage(repair.usage);
      const second = check(repair.text);
      result = second.ok || second.json !== null || result.json === null ? second : result;
    } catch (e) {
      if (isRetryable(e)) return llmError(e);
    }
  }
  if (!result.ok) {
    return done({ status: 'needs_review', ruleJson: result.json, rule: null, verification: [], coverage: [], error: `${result.problem} (after one repair attempt) Enter or fix the rule by hand.`.slice(0, 500) }, usage);
  }

  const rule = result.rule;
  const verification = groundingReport(rule, input.adText).map((v) =>
    v.path === 'effectiveDate' && v.state === 'verified' && input.knownEffectiveDate && input.knownEffectiveDate !== rule.effectiveDate.value
      ? { ...v, state: 'failed' as const, reason: `The Federal Register lists the effective date as ${input.knownEffectiveDate}.` }
      : v,
  );
  const coverage = coverageReport(rule, input.adText);
  const allVerified = verification.every((v) => v.state === 'verified');
  // Coverage warnings never block a human approval, but they do stop auto-approval: that is where an omission slips by.
  const status: RuleStatus = allVerified && !coverage.length && !needsHuman(rule) && input.autoApproveVerified ? 'approved' : 'needs_review';
  return done({ status, ruleJson: rule, rule, verification, coverage, error: null }, usage);
}
