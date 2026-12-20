// TEMPORARY DEV CONSOLE — replaced by the frontend agent (see HANDOFF.md).
import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { invoke } from '@forge/bridge';

const AC = { N734AW: 'demo-ac-n734aw', N218AW: 'demo-ac-n218aw', N561AW: 'demo-ac-n561aw' };
const SPARE = 'demo-prop-spare';
const PROP_N734AW = 'demo-prop-n734aw';
const today = () => new Date().toISOString().slice(0, 10);

type Step = { label: string; name: string; payload: () => Record<string, unknown> };

const DEMO_FLOW: Step[] = [
  { label: '1. Seed demo', name: 'seedDemo', payload: () => ({}) },
  { label: '2. Preview install (spare prop 776120 → N734AW)', name: 'previewInstall', payload: () => ({ componentId: SPARE, aircraftId: AC.N734AW, date: today(), replaceComponentId: PROP_N734AW }) },
  { label: '3. Install', name: 'installComponent', payload: () => ({ componentId: SPARE, aircraftId: AC.N734AW, date: today(), replaceComponentId: PROP_N734AW }) },
  { label: '4. Check dispatch N734AW 7 h', name: 'checkDispatch', payload: () => ({ aircraftId: AC.N734AW, plannedHours: 7, flightDate: today() }) },
];

const OTHER: Step[] = [
  { label: 'Reset demo', name: 'resetDemo', payload: () => ({}) },
  { label: 'getCapabilities', name: 'getCapabilities', payload: () => ({}) },
  { label: 'getFleet', name: 'getFleet', payload: () => ({}) },
  { label: 'Check dispatch N734AW 5 h', name: 'checkDispatch', payload: () => ({ aircraftId: AC.N734AW, plannedHours: 5, flightDate: today() }) },
  { label: 'Check dispatch N561AW 1 h', name: 'checkDispatch', payload: () => ({ aircraftId: AC.N561AW, plannedHours: 1, flightDate: today() }) },
];

/** Real calls against the seeded site, in order. The output becomes mocks/*.json. Ends by reseeding. */
function captureScript(): { key: string; name: string; payload: Record<string, unknown> }[] {
  const t = today();
  return [
    { key: 'resetDemo', name: 'resetDemo', payload: {} },
    { key: 'seedDemo', name: 'seedDemo', payload: {} },
    { key: 'getCapabilities', name: 'getCapabilities', payload: {} },
    { key: 'getSettings', name: 'getSettings', payload: {} },
    { key: 'listProjects', name: 'listProjects', payload: {} },
    { key: 'getFleet', name: 'getFleet', payload: {} },
    { key: 'getAircraft.N734AW', name: 'getAircraft', payload: { id: AC.N734AW } },
    { key: 'getAircraft.N561AW', name: 'getAircraft', payload: { id: AC.N561AW } },
    { key: 'listComponents.all', name: 'listComponents', payload: { location: 'all' } },
    { key: 'listComponents.spare', name: 'listComponents', payload: { location: 'spare' } },
    { key: 'getComponent.spare', name: 'getComponent', payload: { id: SPARE } },
    { key: 'getComponent.N561AW-prop', name: 'getComponent', payload: { id: 'demo-prop-n561aw' } },
    { key: 'getComponent.N561AW-engine', name: 'getComponent', payload: { id: 'demo-eng-n561aw' } },
    { key: 'listRules', name: 'listRules', payload: {} },
    { key: 'getRule.2010-04-05', name: 'getRule', payload: { id: 'demo-rule-2010-04-05' } },
    { key: 'searchFedReg.McCauley', name: 'searchFedReg', payload: { make: 'McCauley', limit: 5 } },
    { key: 'checkDispatch.N734AW-7h-before-swap', name: 'checkDispatch', payload: { aircraftId: AC.N734AW, plannedHours: 7, flightDate: t } },
    { key: 'checkDispatch.N561AW-1h-records-gap', name: 'checkDispatch', payload: { aircraftId: AC.N561AW, plannedHours: 1, flightDate: t } },
    { key: 'previewInstall.swap', name: 'previewInstall', payload: { componentId: SPARE, aircraftId: AC.N734AW, date: t, replaceComponentId: PROP_N734AW } },
    { key: 'installComponent.swap', name: 'installComponent', payload: { componentId: SPARE, aircraftId: AC.N734AW, date: t, replaceComponentId: PROP_N734AW } },
    { key: 'checkDispatch.N734AW-7h-after-swap', name: 'checkDispatch', payload: { aircraftId: AC.N734AW, plannedHours: 7, flightDate: t } },
    { key: 'checkDispatch.N734AW-5h-after-swap', name: 'checkDispatch', payload: { aircraftId: AC.N734AW, plannedHours: 5, flightDate: t } },
    { key: 'setApplicability.N561AW-engine', name: 'setApplicability', payload: { componentId: 'demo-eng-n561aw', ruleId: 'demo-rule-2026-22-13', applies: false, note: 'Crankshaft serial checked against the AD table: not affected.' } },
    { key: 'recordCompliance.N561AW-prop', name: 'recordCompliance', payload: { componentId: 'demo-prop-n561aw', ruleId: 'demo-rule-2010-04-05', actionId: 'n', date: t, method: 'Inspected per AD 2010-04-05 (n)' } },
    { key: 'logFlight.N218AW', name: 'logFlight', payload: { aircraftId: AC.N218AW, date: t, hours: 1.4 } },
    { key: 'removeComponent.N734AW-prop', name: 'removeComponent', payload: { componentId: SPARE, date: t } },
    { key: 'error.CONFLICT.not-installed', name: 'removeComponent', payload: { componentId: PROP_N734AW, date: t } },
    { key: 'createAircraft', name: 'createAircraft', payload: { registration: 'N999AW', make: 'Cessna', model: '152', serial: 'DEMO-CAPTURE', __devDemo: true } },
    { key: 'createComponent', name: 'createComponent', payload: { kind: 'propeller', make: 'McCauley', model: '1A103/TCM6958', serial: 'DEMO-CAPTURE', totalHours: 100, asOfDate: t, __devDemo: true } },
    { key: 'error.NOT_FOUND', name: 'getAircraft', payload: { id: 'no-such-aircraft' } },
    { key: 'error.VALIDATION', name: 'checkDispatch', payload: { aircraftId: AC.N734AW, plannedHours: -1 } },
    { key: 'error.UNAVAILABLE.importAd', name: 'importAd', payload: { frDocumentNumber: '2010-3113' } },
    { key: 'resetDemo.after', name: 'resetDemo', payload: {} },
    { key: 'seedDemo.after', name: 'seedDemo', payload: {} },
  ];
}

function App() {
  const [name, setName] = useState('getFleet');
  const [payload, setPayload] = useState('{}');
  const [out, setOut] = useState('');
  const [busy, setBusy] = useState(false);

  async function call(n: string, p: Record<string, unknown>) {
    setBusy(true);
    const started = Date.now();
    try {
      const res = await invoke(n, p);
      setOut(`// ${n} ${JSON.stringify(p)} — ${Date.now() - started} ms\n` + JSON.stringify(res, null, 2));
    } catch (e) {
      setOut(`// ${n} threw\n${String(e)}`);
    } finally {
      setBusy(false);
    }
  }

  async function capture() {
    setBusy(true);
    const result: Record<string, unknown> = { capturedAt: new Date().toISOString(), calls: {} };
    const calls = result.calls as Record<string, unknown>;
    for (const s of captureScript()) {
      setOut(`capturing ${s.key}…`);
      try {
        calls[s.key] = { resolver: s.name, payload: s.payload, response: await invoke(s.name, s.payload) };
      } catch (e) {
        calls[s.key] = { resolver: s.name, payload: s.payload, threw: String(e) };
      }
    }
    setOut(JSON.stringify(result, null, 2));
    setBusy(false);
  }

  const button = (s: Step) => (
    <button key={s.label} disabled={busy} onClick={() => call(s.name, s.payload())} style={{ marginRight: 8, marginBottom: 8 }}>
      {s.label}
    </button>
  );

  return (
    <div style={{ fontFamily: 'monospace', padding: 16 }}>
      <p><b>Temporary dev console — replaced by the frontend agent.</b></p>
      <p>Demo flow:</p>
      <div>{DEMO_FLOW.map(button)}</div>
      <p>Other:</p>
      <div>
        {OTHER.map(button)}
        <button disabled={busy} onClick={capture} style={{ marginRight: 8, marginBottom: 8 }}>Capture mocks (resets + reseeds)</button>
      </div>
      <p>
        Resolver: <input value={name} onChange={(e) => setName(e.target.value)} />{' '}
        <button disabled={busy} onClick={() => { try { call(name, JSON.parse(payload || '{}')); } catch (e) { setOut(String(e)); } }}>Call</button>
      </p>
      <textarea rows={4} cols={80} value={payload} onChange={(e) => setPayload(e.target.value)} />
      <p>Output (click inside, select all, copy):</p>
      <textarea readOnly rows={30} style={{ width: '100%' }} value={busy && !out.startsWith('capturing') ? 'calling…' : out} />
    </div>
  );
}

createRoot(document.getElementById('root')!).render(<App />);
