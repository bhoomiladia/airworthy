// TEMPORARY DEV CONSOLE — replaced by the frontend agent (see HANDOFF.md).
import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { invoke } from '@forge/bridge';

const QUICK: { label: string; name: string; payload: string }[] = [
  { label: 'Spike: Forge LLM', name: 'spikeLlm', payload: '{}' },
  { label: 'Spike: Federal Register fetch', name: 'spikeFedReg', payload: '{}' },
];

function App() {
  const [name, setName] = useState('spikeLlm');
  const [payload, setPayload] = useState('{}');
  const [out, setOut] = useState('');
  const [busy, setBusy] = useState(false);

  async function call(n: string, p: string) {
    setBusy(true);
    const started = Date.now();
    try {
      const res = await invoke(n, JSON.parse(p || '{}'));
      setOut(`// ${n} — ${Date.now() - started} ms\n` + JSON.stringify(res, null, 2));
    } catch (e) {
      setOut(`// ${n} threw\n${String(e)}`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div style={{ fontFamily: 'monospace', padding: 16 }}>
      <p><b>Temporary dev console — replaced by the frontend agent.</b></p>
      <div>
        {QUICK.map((q) => (
          <button key={q.label} disabled={busy} onClick={() => call(q.name, q.payload)} style={{ marginRight: 8 }}>
            {q.label}
          </button>
        ))}
      </div>
      <p>
        Resolver: <input value={name} onChange={(e) => setName(e.target.value)} />{' '}
        <button disabled={busy} onClick={() => call(name, payload)}>Call</button>
      </p>
      <textarea rows={6} cols={80} value={payload} onChange={(e) => setPayload(e.target.value)} />
      <pre style={{ whiteSpace: 'pre-wrap' }}>{busy ? 'calling…' : out}</pre>
    </div>
  );
}

createRoot(document.getElementById('root')!).render(<App />);
