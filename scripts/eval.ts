/**
 * Extraction eval → EVAL.md. Runs the real pipeline (Forge LLM + verifier) on every fixture through the temporary,
 * token-guarded eval web trigger, then scores each result against its fixture target.
 *
 *   EVAL_URL=<web trigger URL> EVAL_TOKEN=<token> npx tsx scripts/eval.ts start     # queue all fixtures
 *   EVAL_URL=... EVAL_TOKEN=... npx tsx scripts/eval.ts collect                       # poll; saves eval/results.json
 *   npx tsx scripts/eval.ts report                                                    # writes EVAL.md
 *
 * `report` works offline on eval/results.json. `start` and `collect` need the dev-only eval web trigger, which was
 * removed at the backend-handoff tag: restore src/eval/trigger.ts and its manifest entries from commit b1b3903, deploy
 * to development, set the encrypted EVAL_TOKEN variable, and remove them again afterwards.
 */
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseRule, type Rule } from '../packages/engine/src';
import { LLM_MODEL, pickExamples } from '../src/extract/prompt';
import { scoreRule } from '../src/eval/score';
import { coverageReport } from '../src/extract/coverage';
import { groundingReport } from '../src/extract/verify';

const root = join(import.meta.dirname, '..');
const fx = join(root, 'packages', 'engine', 'test', 'fixtures');
const resultsFile = join(root, 'eval', 'results.json');
const docs = readdirSync(join(fx, 'targets')).filter((f) => f.endsWith('.json')).map((f) => f.replace(/\.json$/, '')).sort();
const target = (doc: string) => JSON.parse(readFileSync(join(fx, 'targets', `${doc}.json`), 'utf8')) as { verifiedBy: string | null; rule: Rule };
const rawText = (doc: string) => readFileSync(join(fx, 'raw', `${doc}.txt`), 'utf8');

type EvalResult = { status: string; rule: unknown; verification: { path: string; state: string; reason: string | null }[]; error: string | null; usage: { inputTokens: number | null; outputTokens: number | null } | null; ms: number | null; attempts: number };

async function post(body: unknown): Promise<unknown> {
  const url = process.env.EVAL_URL;
  const token = process.env.EVAL_TOKEN;
  if (!url || !token) throw new Error('Set EVAL_URL and EVAL_TOKEN.');
  const res = await fetch(url, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const text = await res.text();
  if (!res.ok) throw new Error(`HTTP ${res.status}: ${text.slice(0, 300)}`);
  return JSON.parse(text);
}

async function start() {
  const title = (t: string) => /Airworthiness Directives;[^\n]*(?:\n[^\n[]+)?/.exec(t)?.[0].replace(/\s+/g, ' ').trim();
  const payload = docs.map((id) => ({ id, text: rawText(id), title: title(rawText(id)), frDocumentNumber: id }));
  console.log(await post({ action: 'start', docs: payload }));
}

async function collect() {
  const deadline = Date.now() + Number(process.env.EVAL_WAIT_MINUTES ?? 30) * 60_000;
  let results: Record<string, EvalResult | null> = {};
  for (;;) {
    results = (await post({ action: 'results', ids: docs })) as Record<string, EvalResult | null>;
    const done = docs.filter((d) => results[d]);
    console.log(`${new Date().toISOString().slice(11, 19)} ${done.length}/${docs.length} done`);
    if (done.length === docs.length || Date.now() > deadline) break;
    await new Promise((r) => setTimeout(r, 20_000));
  }
  mkdirSync(join(root, 'eval'), { recursive: true });
  writeFileSync(resultsFile, JSON.stringify({ collectedAt: new Date().toISOString(), model: LLM_MODEL, results }, null, 1) + '\n');
  console.log(`Saved ${resultsFile}`);
}

const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : 'n/a');
const short = (v: unknown) => {
  const s = typeof v === 'string' ? v : JSON.stringify(v);
  return (s.length > 90 ? `${s.slice(0, 87)}…` : s).replace(/\|/g, '\\|');
};

function report() {
  const { collectedAt, model, results } = JSON.parse(readFileSync(resultsFile, 'utf8')) as { collectedAt: string; model: string; results: Record<string, EvalResult | null> };
  const rows: string[] = [];
  const details: string[] = [];
  let correct = 0, total = 0, verified = 0, fieldsChecked = 0, schemaOk = 0, anyFailed = 0, ms = 0, msN = 0, tokIn = 0, tokOut = 0;
  let covTotal = 0, covRules = 0, covTargetTotal = 0;
  const covKinds: Record<string, number> = {};
  for (const doc of docs) {
    const t = target(doc);
    const r = results[doc];
    const parsed = r?.rule ? parseRule(r.rule) : null;
    const got = parsed?.ok ? parsed.rule : null;
    const s = scoreRule(t.rule, got);
    // Re-run the current verifier on the saved output, so EVAL.md reflects today's checks without new LLM calls.
    const v = got ? groundingReport(got, rawText(doc)) : (r?.verification ?? []);
    const ok = v.filter((x) => x.state === 'verified').length;
    const failed = v.filter((x) => x.state === 'failed');
    const cov = got ? coverageReport(got, rawText(doc)) : [];
    const covTarget = coverageReport(t.rule, rawText(doc));
    covTotal += cov.length; covTargetTotal += covTarget.length; if (cov.length) covRules++;
    for (const c of cov) covKinds[c.kind] = (covKinds[c.kind] ?? 0) + 1;
    correct += s.correct; total += s.total; verified += ok; fieldsChecked += v.length;
    if (got) schemaOk++;
    if (failed.length) anyFailed++;
    if (r?.ms) { ms += r.ms; msN++; }
    tokIn += r?.usage?.inputTokens ?? 0; tokOut += r?.usage?.outputTokens ?? 0;
    const examples = pickExamples(rawText(doc), doc).map((e) => e.frDocumentNumber).join(', ');
    rows.push(`| ${doc} | ${t.rule.adNumber.value} | ${t.verifiedBy ? 'verified' : 'draft'} | ${r ? r.status : 'no result'} | ${got ? 'yes' : 'no'} | ${ok}/${v.length} | ${s.correct}/${s.total} (${pct(s.correct, s.total)}) | ${got ? cov.length : '–'} | ${covTarget.length} | ${s.extraApplicability}/${s.extraActions} | ${r?.ms ? (r.ms / 1000).toFixed(1) : '–'} | ${examples} |`);
    const wrong = s.fields.filter((f) => !f.ok);
    if (wrong.length || failed.length || cov.length || covTarget.length || r?.error) {
      details.push(`### ${doc} (AD ${t.rule.adNumber.value})`);
      if (r?.error) details.push(`- Error: ${short(r.error)}`);
      for (const f of wrong) details.push(`- Differs from target: \`${f.field}\` expected \`${short(f.expected)}\`, got \`${short(f.got)}\``);
      for (const f of failed) details.push(`- Verifier failed \`${f.path}\`: ${f.reason}`);
      for (const c of cov) details.push(`- Coverage warning (${c.kind}): \`${c.value}\` in ${c.paragraph} is not used by any field`);
      for (const c of covTarget) details.push(`- Coverage warning on the **target** (${c.kind}): \`${c.value}\` in ${c.paragraph}`);
      details.push('');
    }
  }
  const verifiedDocs = docs.filter((d) => target(d).verifiedBy);
  const md = `# EVAL.md — extraction accuracy

Generated by \`scripts/eval.ts\` from \`eval/results.json\` (collected ${collectedAt}; verifier re-run with the current code when the report was written). Model: \`${model}\` via Forge LLM, run inside Forge on the dev site through the same pipeline as \`importAd\` (sections → prompt with two worked examples → JSON → zod → quote verifier).

**Read this first:** **${verifiedDocs.length} of ${docs.length} targets verified**${verifiedDocs.length ? ` (${verifiedDocs.join(', ')})` : ''}; the rest are **drafts**. A target counts as verified once a team member sets \`verifiedBy\` in \`packages/engine/test/fixtures/targets/\`. For a draft target, a "difference from target" can be an extraction error or a target error. The worked examples in the prompt are also drafts, and an AD is never shown as its own example.

## Summary

| Metric | Value |
|---|---|
| Fixtures | ${docs.length} |
| Output parsed as a valid rule | ${schemaOk}/${docs.length} |
| Field accuracy vs target (all fixtures) | ${correct}/${total} (${pct(correct, total)}) |
| Fields verified by the quote verifier | ${verified}/${fieldsChecked} (${pct(verified, fieldsChecked)}) |
| Rules with at least one failed field (→ human review) | ${anyFailed}/${docs.length} |
| Coverage warnings on extracted rules (values in the AD no field uses) | ${covTotal} on ${covRules}/${docs.length} rules${covTotal ? ` (${Object.entries(covKinds).map(([k, n]) => `${n} ${k}`).join(', ')})` : ''} |
| Coverage warnings on the draft targets | ${covTargetTotal} |
| Mean extraction time | ${msN ? (ms / msN / 1000).toFixed(1) : '–'} s |
| Tokens (in / out, total) | ${tokIn} / ${tokOut} |

Every extracted rule goes to \`needs_review\` unless \`autoApproveVerified\` is on, every field verified, there are no conditions and no coverage warnings. The LLM never computes a deadline: the engine does.

## Per fixture

| FR doc | AD | Target | Status | Valid | Verified fields | Accuracy vs target | Coverage warnings | Target coverage warnings | Extra appl./actions | Time (s) | Prompt examples |
|---|---|---|---|---|---|---|---|---|---|---|---|
${rows.join('\n')}

## Field scoring

adNumber; effectiveDate; per applicability entry (matched by kind and make): models (as a set), serials, excludes, whether a conditionsNote exists; per action (matched by paragraph id): initial thresholds and logic, repeat, whether a condition exists, whether a terminating action note exists. Quotes are not scored here: the verifier checks them.

## Coverage check

The quote verifier proves that what a rule says is in the AD; the coverage check (\`src/extract/coverage.ts\`) looks the other way. It scans the AD's applicability and compliance paragraphs for numbers with a time unit, serial ranges, engine-style models (applicability only, same family as the rule's models) and sub-paragraphs that require an action at a time, and warns about each one no rule field uses (a conditions note counts). Warnings never block a human approval; they stop auto-approval.

Mutation test on the draft targets (remove one thing, see if it is flagged): dropped actions 12/12, dropped serial ranges 1/1, dropped exact models 470/476 (misses: propeller-style models such as \`HC-(1,D)2(X,V,MV)20-7\`, which are not scanned, \`TSIOF-550-K\` and a family name already covered by its dash models). Not scanned: dates, single serials, serial tables. Follow-ups on a finding ("If any cracks are found, … before further flight, remove …") are not flagged because the DSL does not model them.

## Differences, verifier failures and coverage warnings

${details.join('\n') || 'None.'}
`;
  writeFileSync(join(root, 'EVAL.md'), md);
  console.log(`Wrote EVAL.md: ${correct}/${total} fields match targets, ${verified}/${fieldsChecked} verified, ${covTotal} coverage warnings on ${covRules} rules (targets: ${covTargetTotal}).`);
}

const cmd = process.argv[2];
(cmd === 'start' ? start() : cmd === 'collect' ? collect() : cmd === 'report' ? Promise.resolve(report()) : Promise.reject(new Error('usage: eval.ts start | collect | report'))).catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
