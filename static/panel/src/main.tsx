import { TaskLink, rememberCapabilities } from "../../app/src/tasks";
import { useState, useEffect } from "react";
import { createRoot } from "react-dom/client";
import {
  Data,
  Dispatch,
  ComplianceForm,
  Verdict,
  api,
  partNames,
  readable,
  hours,
  USE_MOCKS,
  Badge,
} from "../../app/src/ui";
function Panel() {
  const [part, setPart] = useState(""),
    [action, setAction] = useState<string | null>(null),
    [refresh, set] = useState(0),
    [notice, notify] = useState("");
  useEffect(() => {
    api("getCapabilities").then((r) => {
      if (r.ok) rememberCapabilities(r.data);
    });
  }, [refresh]);
  function open(id: string, obligationId: string | null = null) {
    setPart(id);
    setAction(obligationId);
    notify("");
  }
  return (
    <main>
      <Data
        key={refresh}
        load={async () => {
          if (USE_MOCKS)
            return {
              ok: false as const,
              error: "Issue context requires Jira.",
            };
          const ctx = await (await import("@forge/bridge")).view.getContext();
          const issueKey = ctx.extension.issue?.key;
          return issueKey
            ? api("dispatchForIssue", { issueKey })
            : { ok: false as const, error: "Issue key unavailable." };
        }}
      >
        {(v) => (
          <>
            {!v.allowed ||
            (v.aircraftRegistration && v.plannedHours != null) ? (
              <>
                {v.aircraftRegistration && (
                  <h2>
                    {v.aircraftRegistration}
                    {v.plannedHours != null && <> · {hours(v.plannedHours)}</>}
                  </h2>
                )}
                <Verdict v={v} open={open} />
                <details>
                  <summary>Check a different aircraft</summary>
                  <Dispatch open={open} />
                </details>
              </>
            ) : (
              <>
                <h2>Link a booking</h2>
                {v.reasons.map((r, i) => (
                  <p key={i}>{readable(r.message)}</p>
                ))}
                Add Jira labels such as <code>aw-aircraft-N734AW</code> and{" "}
                <code>aw-hours-6.5</code>, then refresh.
                <h3>Manual check</h3>
                <Dispatch open={open} />
              </>
            )}
            <button
              onClick={() => {
                set(refresh + 1);
                open("");
              }}
            >
              Refresh booking
            </button>
          </>
        )}
      </Data>
      {notice && (
        <p role="status" className="box ok">
          {notice}
        </p>
      )}
      {part && (
        <Data key={part} load={() => api("getComponent", { id: part })}>
          {(p) => (
            <section>
              <h2>
                {partNames[p.kind]} · {p.serial}
              </h2>
              <Badge s={p.status} />
              {p.obligations.map((o) => (
                <details key={o.id} open={o.id === action}>
                  <summary>
                    {o.adNumber} {o.paragraph}
                  </summary>
                  <TaskLink id={o.id} />
                  {readable(o.reason)}
                  <blockquote>{o.sourceQuote}</blockquote>
                  <h3>Record compliance</h3>
                  <ComplianceForm
                    o={o}
                    saved={() => {
                      open("");
                      notify(
                        "Compliance recorded · " +
                          o.adNumber +
                          " " +
                          o.paragraph,
                      );
                      set((n) => n + 1);
                    }}
                  />
                </details>
              ))}
            </section>
          )}
        </Data>
      )}
    </main>
  );
}
createRoot(document.getElementById("root")!).render(<Panel />);
