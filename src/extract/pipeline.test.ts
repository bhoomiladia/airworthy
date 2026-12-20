import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseRule } from '../../packages/engine/src';
import examples from './examples.generated.json';
import { parseJsonObject, responseText, RetryableLlmError, type ChatFn, type ChatRequest } from './llm';
import { extractRule } from './pipeline';
import { buildMessages, pickExamples } from './prompt';

const dir = join(__dirname, '../../packages/engine/test/fixtures');
const raw = (doc: string) => readFileSync(join(dir, 'raw', `${doc}.txt`), 'utf8');
const target = (doc: string) => JSON.parse(JSON.stringify(JSON.parse(readFileSync(join(dir, 'targets', `${doc}.json`), 'utf8')).rule).replace(/"source":"human"/g, '"source":"llm"'));

/** A fake Forge chat that answers with `answer` (as Forge does: an array of text parts) and records the request. */
function fakeChat(answer: unknown): ChatFn & { last?: ChatRequest } {
  const fn: ChatFn & { last?: ChatRequest } = async (req) => {
    fn.last = req;
    return { choices: [{ finish_reason: 'stop', message: { content: [{ type: 'text', text: typeof answer === 'string' ? answer : JSON.stringify(answer) }] } }], usage: { input_tokens: 9000, output_tokens: 1200 } };
  };
  return fn;
}
const input = (doc: string, extra = {}) => ({ adText: raw(doc), frDocumentNumber: doc, autoApproveVerified: false, ...extra });

describe('prompt', () => {
  it('every worked example parses as a rule', () => {
    for (const e of examples) expect(parseRule(e.rule).ok).toBe(true);
  });
  it('never shows the AD being extracted as an example', () => {
    expect(pickExamples(raw('2010-3113'), '2010-3113').map((e) => e.frDocumentNumber)).toEqual(['2024-25365', 'E8-14312']);
    expect(pickExamples(raw('2010-3113'), null).map((e) => e.frDocumentNumber)).toEqual(['2024-25365', 'E8-14312']); // pasted text
    expect(pickExamples(raw('2026-22785'), '2026-22785').map((e) => e.frDocumentNumber)).toEqual(['2010-3113', '2024-25365']);
  });
  it('sends instructions, two examples, then only the AD sections', () => {
    const m = buildMessages(raw('2026-22785'), { title: 'Airworthiness Directives; Lycoming Engines' });
    expect(m.map((x) => x.role)).toEqual(['system', 'user', 'assistant', 'user', 'assistant', 'user']);
    expect(m[0]!.content).toContain('exact, contiguous substring');
    expect(m[5]!.content).toContain('Title: Airworthiness Directives; Lycoming Engines');
    expect(m[5]!.content).not.toContain('SUPPLEMENTARY INFORMATION');
  });
});

describe('extractRule', () => {
  it('a correct answer verifies, and goes to review by default', async () => {
    const chat = fakeChat(target('2026-22785'));
    const r = await extractRule(input('2026-22785'), chat);
    expect(chat.last!.model).toBe('claude-sonnet-5-5');
    expect(chat.last).not.toHaveProperty('temperature');
    expect(r.status).toBe('needs_review');
    expect(r.verification.every((v) => v.state === 'verified')).toBe(true);
    expect(r.usage).toEqual({ inputTokens: 9000, outputTokens: 1200 });
  });
  it('auto-approves a fully verified rule with no conditions and no coverage warnings when the setting is on', async () => {
    const t = target('2013-17664');
    for (const a of t.applicability) delete a.conditionsNote;
    const r = await extractRule(input('2013-17664', { autoApproveVerified: true }), fakeChat(t));
    expect(r.coverage).toEqual([]);
    expect(r.status).toBe('approved');
  });
  it('coverage warnings stop auto-approval (demo AD: (f)(1), (g)(1), (g)(2) have no action of their own)', async () => {
    const r = await extractRule(input('2010-3113', { autoApproveVerified: true }), fakeChat(target('2010-3113')));
    expect(r.verification.every((v) => v.state === 'verified')).toBe(true);
    expect(r.coverage.map((c) => c.value)).toEqual(['(f)(1)', '(g)(1)', '(g)(2)']);
    expect(r.status).toBe('needs_review');
  });
  it('never auto-approves a rule with a conditionsNote', async () => {
    expect((await extractRule(input('2026-22785', { autoApproveVerified: true }), fakeChat(target('2026-22785')))).status).toBe('needs_review');
  });
  it('a wrong number fails its field and blocks auto-approval', async () => {
    const t = target('2010-3113');
    t.actions[0].repeat.value.hours = 500;
    const r = await extractRule(input('2010-3113', { autoApproveVerified: true }), fakeChat(t));
    expect(r.status).toBe('needs_review');
    expect(r.verification.filter((v) => v.state === 'failed').map((v) => v.path)).toEqual(['actions[0].repeat']);
  });
  it('the model cannot claim "human" source', async () => {
    const t = JSON.parse(JSON.stringify(target('2010-3113')).replace(/"source":"llm"/g, '"source":"human"'));
    const r = await extractRule(input('2010-3113'), fakeChat(t));
    expect(r.verification.some((v) => v.state === 'human')).toBe(false);
  });
  it('cross-checks the effective date with Federal Register metadata', async () => {
    const r = await extractRule(input('2010-3113', { knownEffectiveDate: '2010-03-11' }), fakeChat(target('2010-3113')));
    expect(r.verification.find((v) => v.path === 'effectiveDate')).toMatchObject({ state: 'failed', reason: 'The Federal Register lists the effective date as 2010-03-11.' });
  });
  it('tolerates code fences around the JSON', async () => {
    const r = await extractRule(input('2010-3113'), fakeChat('```json\n' + JSON.stringify(target('2010-3113')) + '\n```'));
    expect(r.rule).not.toBeNull();
  });
  it('output that is not JSON, twice → needs review with an error, no rule', async () => {
    const r = await extractRule(input('2010-3113'), fakeChat('I cannot help with that.'));
    expect(r).toMatchObject({ status: 'needs_review', rule: null });
    expect(r.error).toContain('not valid JSON');
    expect(r.error).toContain('after one repair attempt');
  });
  it('a JSON syntax error is repaired with one more call that quotes the error', async () => {
    const good = JSON.stringify(target('2010-3113'));
    const calls: ChatRequest[] = [];
    const chat: ChatFn = async (req) => {
      calls.push(req);
      const text = calls.length === 1 ? good.slice(0, 200) + '"oops' + good.slice(200) : good;
      return { choices: [{ finish_reason: 'stop', message: { content: text } }], usage: { input_tokens: 100, output_tokens: 10 } };
    };
    const r = await extractRule(input('2010-3113'), chat);
    expect(r.rule).not.toBeNull();
    expect(calls).toHaveLength(2);
    expect(calls[1]!.messages.at(-1)!.content).toMatch(/^That was not valid JSON \(.+\)\. Return the corrected JSON object only\./);
    expect(r.usage).toEqual({ inputTokens: 200, outputTokens: 20 });
  });
  it('JSON that does not match the schema, twice → needs review with the issues', async () => {
    const t = target('2010-3113');
    t.adNumber.value = '2010-4-5';
    const r = await extractRule(input('2010-3113'), fakeChat(t));
    expect(r.status).toBe('needs_review');
    expect(r.rule).toBeNull();
    expect(r.ruleJson).not.toBeNull(); // kept, so a person can fix it
    expect(r.error).toContain('adNumber.value: AD number like 2008-13-28');
  });
  it('a schema mismatch is repaired with one more call that quotes the issues', async () => {
    const bad = target('2010-3113');
    bad.actions[0].initial.value.thresholds = [];
    const calls: ChatRequest[] = [];
    const chat: ChatFn = async (req) => {
      calls.push(req);
      return { choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(calls.length === 1 ? bad : target('2010-3113')) } }] };
    };
    const r = await extractRule(input('2010-3113'), chat);
    expect(r.rule).not.toBeNull();
    expect(calls[1]!.messages.at(-1)!.content).toContain('does not match the schema: actions.0.initial.value.thresholds');
  });
  it('an LLM error → failed', async () => {
    const r = await extractRule(input('2010-3113'), async () => { throw new Error('model unavailable'); });
    expect(r).toMatchObject({ status: 'failed', error: 'The LLM call failed: model unavailable' });
  });
  it('quota and rate limits are retryable, not failures', async () => {
    await expect(extractRule(input('2010-3113'), async () => { throw new Error('429 FORGE_LLMS_USAGE_QUOTA_EXCEEDED'); })).rejects.toBeInstanceOf(RetryableLlmError);
  });
  it('a truncated answer goes to review', async () => {
    const r = await extractRule(input('2010-3113'), async () => ({ choices: [{ finish_reason: 'length', message: { content: '{"adNumber":' } }] }));
    expect(r.status).toBe('needs_review');
  });
});

describe('llm helpers', () => {
  it('reads string and part-array content', () => {
    expect(responseText({ choices: [{ message: { content: 'x' } }] })).toBe('x');
    expect(responseText({ choices: [{ message: { content: [{ type: 'text', text: 'a' }, { type: 'text', text: 'b' }] } }] })).toBe('ab');
  });
  it('finds the object inside prose', () => {
    expect(parseJsonObject('Here it is: {"a": 1} done')).toEqual({ a: 1 });
  });
});
