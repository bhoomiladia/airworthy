/**
 * Recaptures mocks/*.json from the live dev site through the TEMPORARY eval web trigger's `call` action
 * (the dev console that did this before was replaced by the real UI).
 *   set -a; . $HOME/.airworthy-eval.env; set +a; npx tsx scripts/capture-mocks.ts
 * Then: npx tsx scripts/split-mocks.ts <printed path>
 * The flow resets and reseeds the demo data, walks the demo, and reseeds at the end so the site is left seeded.
 * Not recaptured (no user context, or costs LLM quota): listProjects, dispatchForIssue, importAd.
 * The trigger was removed at the backend-handoff tag; to recapture, restore it from commit b1b3903 (see scripts/eval.ts).
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const url = process.env.EVAL_URL;
const token = process.env.EVAL_TOKEN;
if (!url || !token) throw new Error('EVAL_URL and EVAL_TOKEN must be set (see HANDOFF.md §8)');

const today = new Date().toLocaleDateString('en-CA'); // YYYY-MM-DD, local
const N734 = 'demo-ac-n734aw';
const swap = { componentId: 'demo-prop-spare', aircraftId: N734, date: today, replaceComponentId: 'demo-prop-n734aw' };

// Order matters: each step sees the state the previous ones left.
const steps: [key: string, resolver: string, payload: unknown][] = [
  ['resetDemo', 'resetDemo', {}],
  ['seedDemo', 'seedDemo', {}],
  ['getCapabilities', 'getCapabilities', {}],
  ['getSettings', 'getSettings', {}],
  ['getFleet', 'getFleet', {}],
  ['listRules', 'listRules', {}],
  ['getRule.2010-04-05', 'getRule', { id: 'demo-rule-2010-04-05' }],
  ['getAircraft.N734AW', 'getAircraft', { id: N734 }],
  ['getAircraft.N561AW', 'getAircraft', { id: 'demo-ac-n561aw' }],
  ['error.NOT_FOUND', 'getAircraft', { id: 'no-such-aircraft' }],
  ['listComponents.all', 'listComponents', { location: 'all' }],
  ['listComponents.spare', 'listComponents', { location: 'spare' }],
  ['getComponent.spare', 'getComponent', { id: 'demo-prop-spare' }],
  ['getComponent.N561AW-prop', 'getComponent', { id: 'demo-prop-n561aw' }],
  ['getComponent.N561AW-engine', 'getComponent', { id: 'demo-eng-n561aw' }],
  ['checkDispatch.N561AW-1h-records-gap', 'checkDispatch', { aircraftId: 'demo-ac-n561aw', plannedHours: 1, flightDate: today }],
  ['checkDispatch.N734AW-7h-before-swap', 'checkDispatch', { aircraftId: N734, plannedHours: 7, flightDate: today }],
  ['error.VALIDATION', 'checkDispatch', { aircraftId: N734, plannedHours: -1 }],
  ['previewInstall.swap', 'previewInstall', swap],
  ['installComponent.swap', 'installComponent', swap],
  ['checkDispatch.N734AW-7h-after-swap', 'checkDispatch', { aircraftId: N734, plannedHours: 7, flightDate: today }],
  ['checkDispatch.N734AW-5h-after-swap', 'checkDispatch', { aircraftId: N734, plannedHours: 5, flightDate: today }],
  ['error.CONFLICT.not-installed', 'removeComponent', { componentId: 'demo-prop-n734aw', date: today }],
  ['logFlight.N218AW', 'logFlight', { aircraftId: 'demo-ac-n218aw', date: today, hours: 1.4 }],
  ['recordCompliance.N561AW-prop', 'recordCompliance', { componentId: 'demo-prop-n561aw', ruleId: 'demo-rule-2010-04-05', actionId: 'n', date: today, method: 'Inspected per AD 2010-04-05 (n)' }],
  ['setApplicability.N561AW-engine', 'setApplicability', { componentId: 'demo-eng-n561aw', ruleId: 'demo-rule-2026-22-13', applies: false, note: 'Crankshaft serial checked against the AD table: not affected.' }],
  // Before createComponent: the throwaway capture prop must not get a real Jira task.
  ['syncComplianceTasks', 'syncComplianceTasks', {}],
  ['createAircraft', 'createAircraft', { registration: 'N999AW', make: 'Cessna', model: '152', serial: 'DEMO-CAPTURE', __devDemo: true }],
  ['createComponent', 'createComponent', { kind: 'propeller', make: 'McCauley', model: '1A103/TCM6958', serial: 'DEMO-CAPTURE', totalHours: 100, asOfDate: today, __devDemo: true }],
  ['searchFedReg.McCauley', 'searchFedReg', { make: 'McCauley', limit: 5 }],
  ['resetDemo.after', 'resetDemo', {}],
  ['seedDemo.after', 'seedDemo', {}],
];

async function call(resolver: string, payload: unknown): Promise<unknown> {
  const res = await fetch(url!, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ action: 'call', name: resolver, payload }),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}: ${(await res.text()).slice(0, 200)}`);
  return res.json();
}

async function main() {
  const calls: Record<string, { resolver: string; payload: unknown; response?: unknown; threw?: string }> = {};
  for (const [key, resolver, payload] of steps) {
    try {
      const response = await call(resolver, payload);
      calls[key] = { resolver, payload, response };
      const r = response as { ok: boolean; error?: { code: string } };
      console.log(`${key}: ${r.ok ? 'ok' : `error ${r.error?.code}`}`);
    } catch (e) {
      calls[key] = { resolver, payload, threw: String(e) };
      console.log(`${key}: THREW ${String(e)}`);
    }
  }
  const dir = join(tmpdir(), 'airworthy-capture');
  mkdirSync(dir, { recursive: true });
  const out = join(dir, `capture-${today}.json`);
  writeFileSync(out, JSON.stringify({ capturedAt: today, calls }, null, 2));
  console.log(out);
}

main().catch((e) => { console.error(e); process.exit(1); });
