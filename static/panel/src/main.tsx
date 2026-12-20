// TEMPORARY PANEL — replaced by the frontend agent (see HANDOFF.md).
import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { invoke, view } from '@forge/bridge';

function Panel() {
  const [out, setOut] = useState('loading…');
  useEffect(() => {
    (async () => {
      const ctx = await view.getContext();
      const issueKey = (ctx.extension as { issue?: { key?: string } }).issue?.key;
      if (!issueKey) return setOut('No issue context');
      const res = await invoke('dispatchForIssue', { issueKey }).catch((e) => String(e));
      setOut(JSON.stringify(res, null, 2));
    })();
  }, []);
  return (
    <div style={{ fontFamily: 'monospace' }}>
      <p><b>Temporary panel — replaced by the frontend agent.</b></p>
      <pre style={{ whiteSpace: 'pre-wrap' }}>{out}</pre>
    </div>
  );
}

createRoot(document.getElementById('root')!).render(<Panel />);
