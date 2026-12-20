import { displayDocument } from "./document";
import { useState, useRef, useEffect, useMemo } from "react";
import type {
  Capabilities,
  CoverageWarning,
  Rule,
  RuleDetail,
  RuleSummary,
  Grounded,
  Response,
} from "../../../shared/contract";
import {
  api,
  partNames,
  Data,
  Field,
  Task,
  date,
  formatDate,
  CalendarInput,
  readable,
} from "./ui";
import type { Go } from "./main";
const pending = (r: RuleSummary) => ["queued", "extracting"].includes(r.status);
function Counts({ r }: { r: RuleSummary }) {
  return (
    <>
      <span
        className={
          "badge " +
          (r.status === "approved"
            ? "ok"
            : r.status === "failed"
              ? "block"
              : "unknown")
        }
      >
        {r.status.replace("_", " ")}
      </span>{" "}
      {r.verifiedCount} verified · {r.failedCount} failed{" "}
      <span
        className={"badge " + (r.coverageWarningCount ? "warn" : "unknown")}
      >
        {r.coverageWarningCount} possible omission
        {r.coverageWarningCount === 1 ? "" : "s"}
      </span>
      {r.error && <p role="alert">{readable(r.error)}</p>}
    </>
  );
}
export function Ads({ c, go }: { c: Capabilities; go: Go }) {
  const [results, set] = useState<Response<"searchFedReg">>(),
    [text, paste] = useState(""),
    [manual, edit] = useState(false);
  const imported = ({ ruleId }: { ruleId: string }) =>
    go("Review", ruleId, "Directive imported");
  if (manual)
    return (
      <>
        <button onClick={() => edit(false)}>‹ Back to paste</button>
        <Editor text={text} go={go} />
      </>
    );
  return (
    <>
      <h1>Airworthiness directives</h1>
      <h2>Review queue</h2>
      <Data load={() => api("listRules", {})} poll={(rs) => rs.some(pending)}>
        {(rs) =>
          rs.length ? (
            <div className="queue">
              {rs.map((r) => (
                <article key={r.id}>
                  <div className="bar">
                    <button className="link" onClick={() => go("Review", r.id)}>
                      {r.adNumber ?? "Open directive"} →
                    </button>
                    <div>
                      <Counts r={r} />
                    </div>
                  </div>
                  {r.title}
                </article>
              ))}
            </div>
          ) : (
            <p>Paste a directive below to start your first review.</p>
          )
        }
      </Data>

      <div className="grid imports">
        {c.fedRegReachable && (
          <section>
            <h2>Federal Register</h2>
            <Task
              label="Search"
              run={(f) => api("searchFedReg", { make: f("make") })}
              done={set}
            >
              <Field name="make" label="Manufacturer" />
            </Task>
            {results &&
              !results.length &&
              "No results. Try another make or paste the text."}
            {results?.map((r) => (
              <div className="line" key={r.frDocumentNumber}>
                <b>{r.adNumber ?? r.frDocumentNumber}</b>
                <p>{r.title}</p>Effective {date(r.effectiveDate)}
                {r.alreadyImported ? (
                  " · ✓ Imported"
                ) : (
                  <Task
                    label="Import"
                    run={() =>
                      api("importAd", { frDocumentNumber: r.frDocumentNumber })
                    }
                    done={imported}
                  />
                )}
              </div>
            ))}
          </section>
        )}
        <section>
          <h2>Paste an AD</h2>
          <Task
            label={c.llmAvailable ? "Extract" : "Import for manual review"}
            run={(f) =>
              api("importAd", {
                pastedText: text,
                title: f("title") || undefined,
                effectiveDate: f("date") || undefined,
              })
            }
            done={imported}
          >
            <label>
              Directive text
              <textarea
                rows={5}
                required
                value={text}
                onChange={(e) => paste(e.target.value)}
              />
            </label>
            <div className="row">
              <Field optional label="Title (optional)" name="title" />
              <Field
                optional
                type="date"
                name="date"
                label="Effective date (optional)"
              />
            </div>
          </Task>
          <span
            className="manual"
            tabIndex={!text.trim() ? 0 : undefined}
            aria-describedby={!text.trim() ? "draft-hint" : undefined}
          >
            <button disabled={!text.trim()} onClick={() => edit(true)}>
              Draft manually
            </button>
            {!text.trim() && (
              <span id="draft-hint" role="tooltip">
                Paste directive text above to start a manual draft.
              </span>
            )}
          </span>
        </section>
      </div>
    </>
  );
}
export function Review({ id, go }: { id: string; go: Go }) {
  return (
    <Data load={() => api("getRule", { id })} poll={pending}>
      {(r) =>
        pending(r) ? <Counts r={r} /> : <Editor text={r.adText} r={r} go={go} />
      }
    </Data>
  );
}
const human = <T,>(value: T): Grounded<T> => ({
  value,
  source: "human",
  quote: null,
});
const empty = (): Rule => ({
  adNumber: human(""),
  effectiveDate: human(""),
  applicability: [
    { componentKind: "engine", make: human(""), models: human<string[]>([]) },
  ],
  actions: [
    {
      id: "",
      description: human(""),
      initial: human({ logic: "first", thresholds: [] }),
    },
  ],
});
function Coverage({
  r,
  dirty,
  active,
  focus,
  done,
}: {
  r: RuleDetail;
  dirty: boolean;
  active: string;
  focus: (key: string) => void;
  done: (d: RuleDetail) => void;
}) {
  const pending = r.coverageWarnings.filter((w) => !w.acknowledgement);
  const acknowledged = r.coverageWarnings.filter((w) => w.acknowledgement);
  function warning(w: CoverageWarning) {
    const ack = w.acknowledgement;
    const key = "coverage/" + w.key;
    return (
      <div
        key={w.key}
        className={
          "coverage-note " +
          (ack ? "unknown" : "warn") +
          (active === key ? " selected" : "")
        }
      >
        <div className="bar">
          <b>
            {ack ? "✓ Acknowledged" : "△ Possible omission"} · {w.value}
          </b>
          {w.span && (
            <button type="button" onClick={() => focus(key)}>
              Show in AD
            </button>
          )}
        </div>
        {ack && (
          <>
            <p>{ack.note}</p>
            <small>
              By {ack.by ?? "demo seed"} on {date(ack.at)}
            </small>
          </>
        )}
        {ack ? (
          <details>
            <summary>Source and reason</summary>
            <p>{w.paragraph}</p>
            <p>{w.reason}</p>
            <blockquote>{w.context}</blockquote>
          </details>
        ) : (
          <>
            <p>{w.reason}</p>
            <blockquote>
              <b>{w.paragraph}</b>
              <br />
              {w.context}
            </blockquote>
          </>
        )}
        {ack ? (
          <Task
            disabled={dirty}
            label="Withdraw"
            run={() =>
              api("acknowledgeCoverage", {
                id: r.id,
                keys: [w.key],
                note: null,
              })
            }
            done={done}
          />
        ) : (
          <details>
            <summary>Acknowledge…</summary>
            <Task
              disabled={dirty}
              label="Save acknowledgement"
              run={(f) =>
                api("acknowledgeCoverage", {
                  id: r.id,
                  keys: [w.key],
                  note: f("note"),
                })
              }
              done={done}
            >
              <label>
                Why is this value omitted?
                <textarea name="note" required minLength={3} maxLength={1000} />
              </label>
            </Task>
          </details>
        )}
      </div>
    );
  }
  if (!r.coverageWarnings.length) return null;
  return (
    <div className="coverage">
      <h2>Coverage check</h2>
      {dirty && <p>Save rule changes before changing acknowledgements.</p>}
      {pending.map(warning)}
      {acknowledged.length > 0 && (
        <details>
          <summary>{acknowledged.length} acknowledged</summary>
          {acknowledged.map(warning)}
        </details>
      )}
    </div>
  );
}
function Editor({ text, r, go }: { text: string; r?: RuleDetail; go: Go }) {
  const [edited, setEdited] = useState<Set<string>>(new Set());
  const [rule, set] = useState(() => structuredClone(r?.rule ?? empty())),
    [active, focus] = useState("adNumber"),
    [selection, select] = useState(""),
    [dirty, mark] = useState(false),
    [override, confirm] = useState(false);
  const source = useRef<HTMLDivElement>(null);
  const verification = (path: string) =>
    r?.verification.find((v) => v.path === path);
  const doc = useMemo(() => displayDocument(text), [text]);
  const warning = r?.coverageWarnings.find(
    (w) => "coverage/" + w.key === active,
  );
  const rawSpan = warning?.span ?? verification(active)?.quoteSpan;
  const span =
    rawSpan &&
    rawSpan.start >= 0 &&
    rawSpan.end <= text.length &&
    rawSpan.end > rawSpan.start
      ? {
          start: doc.displayIndex(rawSpan.start),
          end: doc.displayIndex(rawSpan.end),
        }
      : null;
  function captureQuote() {
    const sel = window.getSelection();
    if (!source.current || !sel?.rangeCount || sel.isCollapsed) return;
    const range = sel.getRangeAt(0);
    if (!source.current.contains(range.commonAncestorContainer)) return;
    const prefix = document.createRange();
    prefix.selectNodeContents(source.current);
    prefix.setEnd(range.startContainer, range.startOffset);
    const start = prefix.toString().length;
    select(doc.originalQuote(start, start + range.toString().length));
  }
  useEffect(() => {
    source.current?.querySelector("mark")?.scrollIntoView({ block: "nearest" });
  }, [active]);
  function changed() {
    set(structuredClone(rule));
    mark(true);
    confirm(false);
  }
  function field<T>(
    path: string,
    g: Grounded<T>,
    label: string,
    input?: React.ReactNode,
  ) {
    const v = verification(path);
    function update(value: T) {
      g.value = value;
      g.source = "human";
      changed();
    }
    return (
      <div
        key={path}
        className={"evidence " + (active === path ? "selected" : "")}
        onChangeCapture={() => setEdited((old) => new Set([...old, path]))}
        onFocus={() => focus(path)}
        onClick={() => focus(path)}
      >
        <div className="bar">
          <button type="button" className="link">
            {label}
          </button>
          <small className={v?.state === "failed" ? "block" : ""}>
            {edited.has(path)
              ? "Edited · save to verify"
              : (v?.state ?? (g.source === "human" ? "Human" : "Unverified"))}
          </small>
        </div>
        {input ??
          (typeof g.value === "string" ? (
            <textarea
              aria-label={label}
              rows={2}
              value={g.value}
              onChange={(e) => update(e.target.value as T)}
            />
          ) : (
            <JsonField value={g.value} label={label} update={update} />
          ))}
        {v?.reason && <p className="box block">{readable(v.reason)}</p>}
        {g.quote && <blockquote>{g.quote}</blockquote>}
        {active === path && selection && (
          <div className="row">
            <button
              type="button"
              onClick={() => {
                setEdited((old) => new Set([...old, path]));
                g.quote = selection;
                g.source = "human";
                changed();
              }}
            >
              Use selected quote
            </button>
            {typeof g.value === "string" && (
              <button
                type="button"
                onClick={() => {
                  setEdited((old) => new Set([...old, path]));
                  g.quote = selection;
                  update(selection as T);
                }}
              >
                Fill from selection
              </button>
            )}
          </div>
        )}
      </div>
    );
  }
  const saved = (d: RuleDetail) =>
    go("Review", d.id, "Saved · " + formatDate(d.updatedAt));
  return (
    <>
      <h1>{r?.adNumber ?? "Manual rule"} · Review</h1>
      {r ? (
        <>
          <Counts r={r} />
          {r.status !== "approved" &&
            " · Unverified fields require explicit approval"}
        </>
      ) : (
        <p className="box warn">
          Local draft only. Import the directive before saving a rule. Leaving
          this page discards the draft.
        </p>
      )}
      {r && (
        <section>
          <b>Fleet matches</b>{" "}
          {r.matches.filter((m) => m.result === "yes").length} confirmed{" "}
          {r.matches.map((m) => (
            <button
              key={m.componentId}
              onClick={() => go("Component", m.componentId)}
            >
              {m.componentLabel} ·{" "}
              {m.result === "yes" ? "Applies" : "Needs review"}
            </button>
          ))}
        </section>
      )}
      <div className="grid review">
        <section className="source">
          <h2>Source document</h2>
          <p>
            Focus a field to locate its evidence. Select text to attach a quote.
          </p>
          <div
            ref={source}
            tabIndex={0}
            className="document"
            onMouseUp={captureQuote}
            onKeyUp={captureQuote}
          >
            {span ? (
              <>
                {doc.text.slice(0, span.start)}
                <mark
                  className={warning?.acknowledgement ? "unknown" : undefined}
                >
                  {doc.text.slice(span.start, span.end)}
                </mark>
                {doc.text.slice(span.end)}
              </>
            ) : (
              doc.text || "No source available."
            )}
          </div>
          <label>
            Selected quote
            <input value={selection} onChange={(e) => select(e.target.value)} />
          </label>
        </section>
        <section>
          {r && (
            <Coverage
              r={r}
              dirty={dirty}
              active={active}
              focus={focus}
              done={saved}
            />
          )}
          <h2>Rule fields {dirty && "· Unsaved"}</h2>
          <Task
            label={r ? "Save changes" : "Import source first"}
            disabled={!r || !dirty}
            run={() => api("updateRule", { id: r!.id, rule })}
            done={saved}
          >
            {field("adNumber", rule.adNumber, "AD number")}
            {field(
              "effectiveDate",
              rule.effectiveDate,
              "Effective date",
              <CalendarInput
                label="Effective date"
                required
                value={rule.effectiveDate.value}
                onChange={(next) => {
                  rule.effectiveDate.value = next;
                  changed();
                }}
              />,
            )}
            {rule.applicability.map((a, i) => {
              const path = "applicability[" + i + "].";
              return (
                <div key={i}>
                  <h3>Applicability {i + 1}</h3>
                  <label>
                    Part type
                    <select
                      value={a.componentKind}
                      onChange={(e) => {
                        a.componentKind = e.target
                          .value as typeof a.componentKind;
                        changed();
                      }}
                    >
                      {Object.entries(partNames).map(([value, name]) => (
                        <option key={value} value={value}>
                          {name}
                        </option>
                      ))}
                    </select>
                  </label>
                  {field(path + "make", a.make, "Make")}
                  {field(
                    path + "models",
                    a.models,
                    "Models · comma separated",
                    <input
                      aria-label="Models"
                      value={a.models.value.join(",")}
                      onChange={(e) => {
                        a.models.value = e.target.value
                          .split(",")
                          .map((s) => s.trim());
                        changed();
                      }}
                    />,
                  )}
                  {a.serials ? (
                    field(path + "serials", a.serials, "Serial numbers")
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        a.serials = human({
                          list: [],
                          ranges: [],
                          allSerials: false,
                        });
                        changed();
                      }}
                    >
                      + Serial limits
                    </button>
                  )}
                  {a.excludes &&
                    field(path + "excludes", a.excludes, "Exclusions")}
                  {a.conditionsNote &&
                    field(
                      path + "conditionsNote",
                      a.conditionsNote,
                      "Conditions",
                    )}
                </div>
              );
            })}
            <button
              type="button"
              onClick={() => {
                rule.applicability.push(empty().applicability[0]);
                changed();
              }}
            >
              + Applicability
            </button>
            {rule.actions.map((a, i) => {
              const path = "actions[" + i + "].";
              return (
                <div key={i}>
                  <h3>Action {i + 1}</h3>
                  <label>
                    Paragraph ID
                    <input
                      required
                      value={a.id}
                      onChange={(e) => {
                        a.id = e.target.value;
                        changed();
                      }}
                    />
                  </label>
                  {field(
                    path + "description",
                    a.description,
                    "Required action",
                  )}
                  {field(
                    path + "initial",
                    a.initial,
                    "First deadline",
                    <>
                      <Logic item={a.initial.value} changed={changed} />
                      {a.initial.value.thresholds.map((t, j) => (
                        <div key={j} className="row">
                          <label>
                            Threshold
                            <select
                              value={t.kind}
                              onChange={(e) => {
                                const kind = e.target.value as typeof t.kind;
                                a.initial.value.thresholds[j] =
                                  kind === "calendarDate"
                                    ? { kind, date: "" }
                                    : kind === "event"
                                      ? { kind, event: "" }
                                      : kind === "monthsAfterEffective"
                                        ? { kind, months: 0 }
                                        : kind === "daysAfterEffective"
                                          ? { kind, days: 0 }
                                          : kind === "componentTotalHours" ||
                                              kind === "hoursAfterEffective"
                                            ? { kind, hours: 0 }
                                            : { kind };
                                changed();
                              }}
                            >
                              {[
                                "componentTotalHours",
                                "hoursAfterEffective",
                                "monthsAfterEffective",
                                "daysAfterEffective",
                                "calendarDate",
                                "nextAnnual",
                                "beforeFurtherFlight",
                                "event",
                              ].map((k) => (
                                <option value={k} key={k}>
                                  {k.replace(
                                    /[A-Z]/g,
                                    (s) => " " + s.toLowerCase(),
                                  )}
                                </option>
                              ))}
                            </select>
                          </label>
                          {Object.entries(t)
                            .filter(([k]) => k !== "kind")
                            .map(([k, v]) => (
                              <label key={k}>
                                {k}
                                {k === "date" ? (
                                  <CalendarInput
                                    label="Calendar date"
                                    value={String(v)}
                                    required
                                    onChange={(next) => {
                                      Object.assign(t, { date: next });
                                      changed();
                                    }}
                                  />
                                ) : (
                                  <input
                                    required
                                    type={
                                      typeof v === "number" ? "number" : "text"
                                    }
                                    step="any"
                                    value={v}
                                    onChange={(e) => {
                                      Object.assign(t, {
                                        [k]:
                                          typeof v === "number"
                                            ? +e.target.value
                                            : e.target.value,
                                      });
                                      changed();
                                    }}
                                  />
                                )}
                              </label>
                            ))}
                          <button
                            type="button"
                            onClick={() => {
                              a.initial.value.thresholds.splice(j, 1);
                              changed();
                            }}
                          >
                            Remove
                          </button>
                        </div>
                      ))}
                      <button
                        type="button"
                        onClick={() => {
                          a.initial.value.thresholds.push({
                            kind: "componentTotalHours",
                            hours: 0,
                          });
                          changed();
                        }}
                      >
                        + Threshold
                      </button>
                    </>,
                  )}
                  {a.repeat ? (
                    field(
                      path + "repeat",
                      a.repeat,
                      "Repeat interval",
                      <>
                        <Logic item={a.repeat.value} changed={changed} />
                        {(["hours", "months", "event"] as const).map((k) => (
                          <label key={k}>
                            {k}
                            <input
                              type={k === "event" ? "text" : "number"}
                              step="any"
                              value={a.repeat!.value[k] ?? ""}
                              onChange={(e) => {
                                const v = e.target.value;
                                if (!v) delete a.repeat!.value[k];
                                else
                                  Object.assign(a.repeat!.value, {
                                    [k]: k === "event" ? v : +v,
                                  });
                                changed();
                              }}
                            />
                          </label>
                        ))}
                        <button
                          type="button"
                          onClick={() => {
                            delete a.repeat;
                            changed();
                          }}
                        >
                          Remove repeat
                        </button>
                      </>,
                    )
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        a.repeat = human({ logic: "first" });
                        changed();
                      }}
                    >
                      + Repeat interval
                    </button>
                  )}
                  {a.condition &&
                    field(path + "condition", a.condition, "Condition")}
                  {a.terminatingActionNote &&
                    field(
                      path + "terminatingActionNote",
                      a.terminatingActionNote,
                      "Terminating action",
                    )}
                </div>
              );
            })}
            <button
              type="button"
              onClick={() => {
                rule.actions.push(empty().actions[0]);
                changed();
              }}
            >
              + Action
            </button>
          </Task>
          {r && r.status !== "approved" && r.status !== "rejected" && (
            <>
              {r.failedCount > 0 && (
                <button disabled={dirty} onClick={() => confirm(true)}>
                  Override failures…
                </button>
              )}
              {override && (
                <dialog
                  ref={(d) => {
                    if (d && !d.open) d.showModal();
                  }}
                  onCancel={() => confirm(false)}
                >
                  <h2>Accept {r.failedCount} failed fields?</h2>
                  <button onClick={() => confirm(false)}>Cancel</button>
                  <Task
                    label="Override and approve"
                    run={() =>
                      api("approveRule", { id: r.id, overrideFailed: true })
                    }
                    done={saved}
                  />
                </dialog>
              )}
              <div className="row">
                <Task
                  label="Approve"
                  disabled={dirty || !r.rule || r.failedCount > 0}
                  run={() => api("approveRule", { id: r.id })}
                  done={saved}
                />
                <Task
                  label="Reject"
                  disabled={dirty}
                  run={() => api("rejectRule", { id: r.id })}
                  done={() => go("ADs", "", "Rule rejected")}
                />
              </div>
            </>
          )}
        </section>
      </div>
    </>
  );
}
function Logic({
  item,
  changed,
}: {
  item: { logic: "first" | "later" };
  changed: () => void;
}) {
  return (
    <label>
      Whichever comes
      <select
        value={item.logic}
        onChange={(e) => {
          item.logic = e.target.value as typeof item.logic;
          changed();
        }}
      >
        <option>first</option>
        <option>later</option>
      </select>
    </label>
  );
}
function JsonField<T>({
  value,
  label,
  update,
}: {
  value: T;
  label: string;
  update: (v: T) => void;
}) {
  return (
    <textarea
      aria-label={label}
      rows={6}
      defaultValue={JSON.stringify(value, null, 2)}
      onChange={(e) => {
        try {
          update(JSON.parse(e.target.value));
          e.target.setCustomValidity("");
        } catch {
          e.target.setCustomValidity("Check the JSON syntax");
        }
      }}
    />
  );
}
