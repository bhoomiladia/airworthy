import { IssueLink, TaskLink, rememberCapabilities } from "./tasks";
import { createRoot } from "react-dom/client";
import { useState, useEffect } from "react";
import type {
  AircraftSummary,
  AircraftDetail,
  ComponentSummary,
  ComponentDetail,
  ComponentKind,
  InstallEventDTO,
  Obligation,
  Status,
  Payload,
} from "../../../shared/contract";
import {
  api,
  partNames,
  readable,
  statusNames,
  Data,
  Loading,
  Task,
  Field,
  Badge,
  Dispatch,
  ComplianceForm,
  date,
  hours,
  USE_MOCKS,
} from "./ui";
import { Ads, Review } from "./rules";
import { Setup, disclaimer } from "./setup";

export type Go = (page: string, id?: string, message?: string) => void;
const tabs = ["Fleet", "Components", "ADs", "Setup"];
function App() {
  const [[page, id, msg], set] = useState(["Fleet", "", ""]);
  const [checked, check] = useState(false);
  const [revision, refresh] = useState(0);
  const go: Go = (p, i = "", m = "") => {
    refresh((n) => n + 1);
    set([p, i, m]);
  };
  useEffect(() => {
    if (revision) document.querySelector("main")?.focus();
    window.scrollTo(0, 0);
  }, [revision]);
  const tab = ["Component", "Add component"].includes(page)
    ? "Components"
    : page === "Review"
      ? "ADs"
      : tabs.includes(page)
        ? page
        : "Fleet";
  return (
    <>
      <header>
        <strong>
          <svg width="23" height="23" viewBox="0 0 128 128" aria-hidden="true">
            <rect width="128" height="128" rx="28" fill="#0F766E" />
            <path
              d="M29 102 64 25l35 77"
              fill="none"
              stroke="#FFFFFF"
              strokeWidth="18"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M41 74l15 15 30-31"
              fill="none"
              stroke="#6EE7B7"
              strokeWidth="16"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          Airworthy
        </strong>
        <nav>
          {tabs.map((t) => (
            <button
              key={t}
              aria-current={tab === t ? "page" : undefined}
              onClick={() => go(t)}
            >
              {t}
            </button>
          ))}
        </nav>
        {USE_MOCKS && "Sample data"}
      </header>
      <main tabIndex={-1} key={revision}>
        {msg && (
          <p role="status" className="box ok">
            ✓ {msg}
          </p>
        )}
        <Data
          loading={page === "ADs" || page === "Setup" ? <Loading /> : null}
          load={async () => {
            const result = await api("getCapabilities");
            if (result.ok) rememberCapabilities(result.data);
            return result;
          }}
        >
          {(c) => (
            <>
              {(!c.llmAvailable || !c.fedRegReachable) && (
                <div className="box warn">
                  {!c.fedRegReachable && "Federal Register offline. "}
                  {!c.llmAvailable && "Automatic extraction unavailable. "}
                  <button onClick={() => go("ADs")}>
                    Paste an AD for manual review
                  </button>
                </div>
              )}
              {page === "Setup" && <Setup go={go} c={c} checked={checked} />}
              {page === "ADs" && <Ads go={go} c={c} />}
            </>
          )}
        </Data>
        {!tabs.includes(page) && (
          <button className="link" onClick={() => go(tab)}>
            ‹ {tab}
          </button>
        )}
        {page === "Fleet" && (
          <Data load={() => api("getFleet")}>
            {(fleet) => <Fleet {...{ fleet, go }} />}
          </Data>
        )}
        {page === "Add aircraft" && (
          <section>
            <h1>Add aircraft</h1>
            <Task
              label="Add aircraft"
              run={(f) =>
                api("createAircraft", {
                  registration: f("reg"),
                  make: f("make") || undefined,
                  model: f("model") || undefined,
                  serial: f("serial") || undefined,
                })
              }
              done={(a) => go("Aircraft", a.id, "Aircraft added")}
            >
              <Field label="Registration" name="reg" />
              <Identity optional />
            </Task>
          </section>
        )}
        {page === "Aircraft" && (
          <Data load={() => api("getAircraft", { id })}>
            {(a) => <Aircraft a={a} go={go} />}
          </Data>
        )}
        {["Log flight", "Check dispatch"].includes(page) && (
          <Data load={() => api("getAircraft", { id })}>
            {(a) => (
              <section
                className={
                  page === "Check dispatch" ? "dispatch-entry" : undefined
                }
              >
                <div className="bar">
                  <h1>
                    {page} · {a.registration}
                  </h1>
                  <button onClick={() => go("Aircraft", id)}>
                    Return to aircraft
                  </button>
                </div>
                {page === "Log flight" ? (
                  <Task
                    label={page}
                    run={(f) =>
                      api("logFlight", {
                        aircraftId: id,
                        date: f("date"),
                        hours: +f("hours"),
                      })
                    }
                    done={() => go("Aircraft", id, "Flight logged")}
                  >
                    <Field name="date" label="Flight date" type="date" />
                    <Field
                      name="hours"
                      label="Flight hours"
                      type="number"
                      min={0.1}
                    />
                  </Task>
                ) : (
                  <Dispatch
                    id={id}
                    checked={() => check(true)}
                    open={(i) => go("Component", i)}
                  />
                )}
              </section>
            )}
          </Data>
        )}
        {page === "Install" && <Install aircraft={id} go={go} />}
        {page === "Move" && <Install part={id} go={go} />}
        {page === "Components" && <Components go={go} />}
        {page === "Add component" && <AddPart go={go} />}
        {page === "Component" && (
          <Data load={() => api("getComponent", { id })}>
            {(p) => <Part p={p} go={go} />}
          </Data>
        )}
        {page === "Review" && <Review id={id} go={go} />}
      </main>
      <footer>{disclaimer}</footer>
    </>
  );
}
function Actions({ a, go }: { a: AircraftSummary; go: Go }) {
  return (
    <div className="row">
      <button onClick={() => go("Log flight", a.id)}>Log flight</button>
      <button onClick={() => go("Check dispatch", a.id)}>Check dispatch</button>
    </div>
  );
}
function pace(a: AircraftSummary) {
  return (
    <>
      {hours(a.utilizationHoursPerDay)}/day{" "}
      {a.utilizationIsFallback && "(estimate · no logs)"}
    </>
  );
}
function Fleet({ fleet, go }: { fleet: AircraftSummary[]; go: Go }) {
  const [filter, choose] = useState<Status>();
  const [details, setDetails] = useState<Record<string, Obligation[]>>({});
  const [errors, setErrors] = useState<string[]>([]);
  const [retry, reload] = useState(0);
  useEffect(() => {
    let live = true;
    async function load() {
      const rows: Record<string, Obligation[]> = {};
      const failures: string[] = [];
      // Limit concurrent Forge calls while keeping summary cards usable.
      for (let i = 0; live && i < fleet.length; i += 5) {
        await Promise.all(
          fleet.slice(i, i + 5).map(async (a) => {
            const result = await api("getAircraft", { id: a.id });
            if (result.ok) rows[a.id] = result.data.obligations;
            else if (USE_MOCKS && a.openObligations === 1 && a.worstObligation)
              rows[a.id] = [a.worstObligation];
            else failures.push(a.registration + " · " + result.error);
          }),
        );
      }
      if (live) {
        setDetails(rows);
        setErrors(failures);
      }
    }
    load();
    return () => {
      live = false;
    };
  }, [fleet, retry]);
  const all = Object.values(details).flat();
  const nearest = all
    .flatMap((o) => (o.forecastDate ? [o.forecastDate] : []))
    .sort()[0];
  const review = reviewCount(all);
  const complete = Object.keys(details).length === fleet.length;
  function included(a: AircraftSummary, s: Status) {
    return s === "unknown"
      ? reviewCount(details[a.id] ?? []) > 0
      : a.status === s;
  }

  return (
    <>
      <div className="bar">
        <h1>Fleet</h1>
        <button className="primary" onClick={() => go("Add aircraft")}>
          + Add {fleet.length ? "" : "my first "}aircraft
        </button>
      </div>
      {!fleet.length ? (
        <section className="hero">
          <h2>Obligations follow the part</h2>
          <p>
            Track each serialized part’s directives as it moves between
            aircraft.
          </p>
          <Seed go={go} />
        </section>
      ) : !complete && !errors.length ? (
        <Loading />
      ) : (
        <>
          <div className="stats">
            {(["ok", "attention", "grounded", "unknown"] as Status[]).map(
              (s) => (
                <button
                  key={s}
                  disabled={s === "unknown" && !complete}
                  aria-pressed={filter === s}
                  onClick={() => choose(filter === s ? undefined : s)}
                >
                  {s === "unknown" ? (
                    <>
                      <b>{complete ? review : "—"}</b>
                      <span className="badge unknown">
                        ?{" "}
                        {complete && review === 1
                          ? "AD needs review"
                          : "ADs need review"}
                      </span>
                    </>
                  ) : (
                    <>
                      <b>{fleet.filter((a) => included(a, s)).length}</b>
                      <Badge s={s} />
                    </>
                  )}
                </button>
              ),
            )}
          </div>
          {errors.length ? (
            <div role="alert" className="box warn">
              Fleet totals unavailable. {errors.join(" · ")}{" "}
              <button
                onClick={() => {
                  setErrors([]);
                  reload(retry + 1);
                }}
              >
                Retry
              </button>
            </div>
          ) : (
            <div className="bar overview">
              <span>
                Nearest forecast ·{" "}
                {nearest ? <>about {date(nearest)}</> : "No dated forecast"}
              </span>
            </div>
          )}
          {filter && (
            <button onClick={() => choose(undefined)}>Show all aircraft</button>
          )}
          {fleet
            .filter((a) => !filter || included(a, filter))
            .map((a) => (
              <article key={a.id} className="aircraft">
                <div>
                  <Badge s={a.status} />
                  <h2>
                    <button
                      className="link"
                      onClick={() => go("Aircraft", a.id)}
                    >
                      {a.registration} →
                    </button>
                  </h2>
                  {a.make} {a.model}
                </div>
                <div>
                  <small>
                    {countLabel(a, details[a.id])} · {a.installedComponents}{" "}
                    parts · {pace(a)}
                  </small>
                  {a.worstObligation ? (
                    <>
                      <h3>{remaining(a.worstObligation)}</h3>
                      <div className="driver">
                        <button
                          className="text"
                          onClick={() =>
                            go("Component", a.worstObligation!.componentId)
                          }
                        >
                          <Driver o={a.worstObligation} />
                        </button>
                        <TaskLink id={a.worstObligation.id} />
                      </div>
                      {recordsGap(a.worstObligation) && (
                        <p className="gap-reason">
                          {readable(a.worstObligation.reason)}
                        </p>
                      )}
                    </>
                  ) : (
                    <p>No limiting obligation reported.</p>
                  )}
                  {reviewCount(details[a.id] ?? []) > 0 && (
                    <div className="badge unknown">
                      +{reviewText(reviewCount(details[a.id]))}
                    </div>
                  )}
                </div>
                <Actions a={a} go={go} />
              </article>
            ))}
        </>
      )}
    </>
  );
}
function Driver({ o }: { o: Obligation }) {
  return (
    <>
      {o.componentLabel} · AD {o.adNumber} {o.paragraph}
      {o.recurring && o.intervalHours != null && (
        <> · repeating {o.intervalHours} h</>
      )}
      {o.recurring && o.intervalMonths != null && (
        <> · repeating {o.intervalMonths} months</>
      )}
    </>
  );
}
function reviewCount(items: Obligation[]) {
  return new Set(
    items.filter((o) => o.status === "unknown").map((o) => o.ruleId),
  ).size;
}
function reviewText(n: number) {
  return n === 1 ? "1 AD needs review" : n + " ADs need review";
}
function countLabel(
  item: AircraftSummary | ComponentSummary,
  items?: Obligation[],
) {
  if (item.status === "ok") {
    if (!items && item.openObligations > 1) return "Tracked ADs";
    const n = items
      ? new Set(items.map((o) => o.ruleId)).size
      : item.openObligations;
    return n + " tracked AD" + (n === 1 ? "" : "s");
  }
  return (
    item.openObligations +
    " open obligation" +
    (item.openObligations === 1 ? "" : "s")
  );
}
export function Seed({ go }: { go: Go }) {
  return (
    <Task
      label="Load demo fleet"
      run={() => api("seedDemo")}
      done={() => go("Fleet", "", "Demo fleet loaded")}
    />
  );
}
// The contract exposes records gaps in the reason, without a dedicated flag.
function recordsGap(o: Obligation) {
  return o.status === "overdue" && /\brecords gap\b/i.test(o.reason);
}
function remaining(o: Obligation, forecast = true) {
  if (recordsGap(o))
    return <span className="gap">Records gap: no inspection on record</span>;
  return (
    <>
      {o.remainingHours != null && hours(o.remainingHours) + " remaining "}
      {o.remainingDays != null && o.remainingDays + " days remaining "}
      {o.remainingDays == null &&
        o.remainingHours == null &&
        (o.eventNote || "Timing unknown")}
      {forecast && o.forecastDate && <> · about {date(o.forecastDate)}</>}
    </>
  );
}
function History({ items }: { items: InstallEventDTO[] }) {
  return (
    <section>
      <h2>Movement history</h2>
      {items.map((e) => (
        <p key={e.id}>
          {date(e.date)} · {e.componentLabel} {e.type === "install" ? "→" : "←"}{" "}
          {e.aircraftRegistration ?? "Unknown"} · {hours(e.componentHours)}{" "}
          {e.note}
        </p>
      ))}
      {!items.length && "Install a component to start its movement history."}
    </section>
  );
}
function Aircraft({ a, go }: { a: AircraftDetail; go: Go }) {
  return (
    <>
      <div className="bar">
        <h1>
          {a.registration} <Badge s={a.status} />
        </h1>
        <Actions a={a} go={go} />
      </div>
      {a.make} {a.model} {a.serial} · {pace(a)}
      <section>
        <div className="bar">
          <h2>Installed parts</h2>
          <button className="primary" onClick={() => go("Install", a.id)}>
            + Install component
          </button>
        </div>
        {!a.components.length &&
          "Install an engine or propeller to track its obligations."}
        {a.components.map((p) => (
          <div key={p.id} className="line">
            <div className="bar">
              <button className="link" onClick={() => go("Component", p.id)}>
                {partNames[p.kind]} · {p.serial}
              </button>
              <Badge s={p.status} />
            </div>
            {p.make} {p.model} · {hours(p.totalHours)} · since{" "}
            {date(p.installedSince)}
            <details>
              <summary>Remove</summary>
              <Task
                label="Confirm removal"
                run={(f) =>
                  api("removeComponent", { componentId: p.id, date: f("date") })
                }
                done={() =>
                  go("Aircraft", a.id, "Component removed · " + p.serial)
                }
              >
                <Field type="date" label="Removal date" name="date" />
              </Task>
            </details>
          </div>
        ))}
      </section>
      <h2>Obligations</h2>
      <Obligations items={a.obligations} go={go} />
      <div className="grid">
        <History items={a.history} />
        <section>
          <h2>Recent flights</h2>
          {!a.recentFlights.length && "Log a flight to measure utilization."}
          {a.recentFlights.map((f, i) => (
            <p key={i}>
              {date(f.date)} · {hours(f.hours)}
            </p>
          ))}
        </section>
      </div>
    </>
  );
}
function Obligations({
  items,
  go,
  edit = false,
}: {
  items: Obligation[];
  go: Go;
  edit?: boolean;
}) {
  if (!items.length)
    return (
      <p>
        No obligations returned.{" "}
        <button onClick={() => go("ADs")}>Review directives</button>
      </p>
    );
  return (
    <>
      {[...new Set(items.map((o) => o.ruleId))].map((id) => (
        <section key={id}>
          <button className="link" onClick={() => go("Review", id)}>
            AD {items.find((o) => o.ruleId === id)?.adNumber} ↗
          </button>
          {items
            .filter((o) => o.ruleId === id)
            .map((o) => (
              <div className="line" key={o.id}>
                <div className="bar">
                  <div>
                    <Badge s={o.status} />{" "}
                    <b>
                      {o.componentLabel} · {o.paragraph}
                    </b>{" "}
                    <TaskLink id={o.id} />
                  </div>
                  <b>{remaining(o)}</b>
                </div>
                <p>{o.actionDescription}</p>
                <p>{readable(o.reason)}</p>
                <small>
                  Last recorded ·{" "}
                  {o.lastCompliance ? (
                    <>
                      {date(o.lastCompliance.date)} ·{" "}
                      {hours(o.lastCompliance.componentHours)} ·{" "}
                      {o.lastCompliance.aircraftRegistration ??
                        "previous aircraft not recorded"}
                    </>
                  ) : (
                    "No record"
                  )}{" "}
                  {o.recurring && (
                    <>
                      {" "}
                      ·{" "}
                      <abbr title="Time between required actions">
                        Repeat interval
                      </abbr>{" "}
                      {o.intervalHours != null && hours(o.intervalHours)}{" "}
                      {o.intervalMonths != null && o.intervalMonths + " months"}{" "}
                      {o.eventNote}
                    </>
                  )}
                </small>
                <details>
                  <summary>Source quote</summary>
                  <blockquote>
                    {o.sourceQuote || "No quote on record."}
                  </blockquote>
                </details>
                {edit ? (
                  <Records o={o} go={go} />
                ) : (
                  <button onClick={() => go("Component", o.componentId)}>
                    View component
                  </button>
                )}
              </div>
            ))}
        </section>
      ))}
    </>
  );
}
function Records({ o, go }: { o: Obligation; go: Go }) {
  return (
    <>
      <details>
        <summary>Record compliance</summary>
        <ComplianceForm
          o={o}
          saved={() =>
            go(
              "Component",
              o.componentId,
              "Compliance recorded · " + o.paragraph,
            )
          }
        />
      </details>
      <Applicability items={[o]} go={go} />
    </>
  );
}
function Applicability({
  items,
  go,
  card = false,
}: {
  items: Obligation[];
  go: Go;
  card?: boolean;
}) {
  const [expanded, toggle] = useState(false);
  const [index, choose] = useState(0);
  const target = items[index];
  if (!target) return null;
  return (
    <div className="decision">
      <button
        aria-expanded={expanded}
        className={card ? "primary" : "link"}
        onClick={() => toggle(!expanded)}
      >
        Confirm applicability
      </button>
      {expanded && (
        <>
          {items.length > 1 && (
            <label>
              Action
              <select value={index} onChange={(e) => choose(+e.target.value)}>
                {items.map((o, i) => (
                  <option key={o.id} value={i}>
                    AD {o.adNumber} {o.paragraph}
                  </option>
                ))}
              </select>
            </label>
          )}
          {card && <p>{readable(target.reason)}</p>}
          <Task
            key={target.id}
            label="Record decision"
            run={(f) =>
              api("setApplicability", {
                componentId: target.componentId,
                ruleId: target.ruleId,
                actionId: target.actionId,
                applies: f("decision") === "yes",
                note: f("note") || undefined,
              })
            }
            done={() =>
              go(
                card ? "Components" : "Component",
                card ? "" : target.componentId,
                "Decision recorded · " +
                  target.componentLabel +
                  " · AD " +
                  target.adNumber +
                  " " +
                  target.paragraph,
              )
            }
          >
            <label>
              Decision
              <select required name="decision">
                <option value="">Select…</option>
                <option value="yes">Applies</option>
                <option value="no">Does not apply</option>
              </select>
            </label>
            <Field name="note" label="Evidence (optional)" optional />
          </Task>
        </>
      )}
    </div>
  );
}
function location(p: ComponentSummary["location"]) {
  return p === "spare" ? "Spare" : p.registration;
}
function identity(p: ComponentSummary) {
  return (
    <>
      <h2>
        {partNames[p.kind]} · {p.serial}
      </h2>
      {p.make} {p.model} · {hours(p.totalHours)}
    </>
  );
}
function ComponentInfo({ p, go }: { p: ComponentSummary; go: Go }) {
  function info(items: Obligation[]) {
    // Select an explanation matching the supplied status, never derive a verdict.
    const match = {
      grounded: "overdue",
      attention: "due_soon",
      unknown: "unknown",
      ok: "ok",
    }[p.status];
    const o = items.find((o) => o.status === match) ?? items[0];
    return (
      <>
        <p>
          {location(p.location)} ·{" "}
          {countLabel(p, items.length ? items : undefined)}
        </p>
        <p className="reason" title={o ? readable(o.reason) : undefined}>
          {o ? (
            <>
              <span>
                AD {o.adNumber} {o.paragraph}
              </span>{" "}
              ·{" "}
              {recordsGap(o)
                ? "No inspection on record"
                : o.status === "unknown"
                  ? "Confirm applicability or timing"
                  : o.status === "complied"
                    ? "Recorded"
                    : remaining(o, false)}
            </>
          ) : p.openObligations ? (
            "Reason unavailable"
          ) : (
            "No open actions on record"
          )}
        </p>
        {o && <TaskLink id={o.id} />}
        {p.status === "unknown" && (
          <Applicability
            items={items.filter((o) => o.status === "unknown")}
            go={go}
            card
          />
        )}
      </>
    );
  }
  return (
    <article>
      <Badge s={p.status} />
      {identity(p)}
      {!p.openObligations ? (
        info([])
      ) : (
        <Data
          load={async () => {
            const r = await api("getComponent", { id: p.id });
            if (USE_MOCKS && !r.ok) {
              const fleet = await api("getFleet");
              const o =
                fleet.ok &&
                fleet.data.find((a) => a.worstObligation?.componentId === p.id)
                  ?.worstObligation;
              if (o) return { ok: true as const, data: [o] };
            }
            return r.ok ? { ok: true as const, data: r.data.obligations } : r;
          }}
        >
          {(items) => info(items)}
        </Data>
      )}
      <button onClick={() => go("Component", p.id)}>Open records →</button>
    </article>
  );
}
function Components({ go }: { go: Go }) {
  const [filter, choose] = useState("All");
  return (
    <>
      <div className="bar">
        <h1>Components</h1>
        <button className="primary" onClick={() => go("Add component")}>
          + Add component
        </button>
      </div>
      <div className="row chips" role="group" aria-label="Component location">
        {["All", "Installed", "Spares"].map((f) => (
          <button key={f} aria-pressed={filter === f} onClick={() => choose(f)}>
            {f}
          </button>
        ))}
      </div>
      <Data load={() => api("listComponents", { location: "all" })}>
        {(parts) => {
          const shown = parts.filter(
            (p) =>
              filter === "All" ||
              (filter === "Spares") === (p.location === "spare"),
          );
          return (
            <div className="cards">
              {!shown.length && (
                <p>
                  No components here. Add a component or choose another
                  location.
                </p>
              )}
              {shown.map((p) => (
                <ComponentInfo p={p} key={p.id} go={go} />
              ))}
            </div>
          );
        }}
      </Data>
    </>
  );
}
function Identity({ optional = false }) {
  return (
    <div className="row">
      {["Make", "Model", "Serial"].map((n) => (
        <Field
          key={n}
          name={n.toLowerCase()}
          label={n + (optional ? " (optional)" : "")}
          optional={optional}
        />
      ))}
    </div>
  );
}
function AddPart({ go }: { go: Go }) {
  return (
    <section>
      <h1>Add component</h1>
      <Task
        label="Add component"
        run={(f) =>
          api("createComponent", {
            kind: f("kind") as ComponentKind,
            make: f("make"),
            model: f("model"),
            serial: f("serial"),
            totalHours: +f("hours"),
            asOfDate: f("date"),
            installOnAircraftId: f("target") || undefined,
          })
        }
        done={(p) => go("Component", p.id, "Component added")}
      >
        <label>
          Kind
          <select name="kind">
            {Object.entries(partNames).map(([value, name]) => (
              <option key={value} value={value}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <Identity />
        <Field name="hours" label="Total hours" type="number" />
        <Field name="date" label="As of end of day" type="date" />
        <Data load={() => api("getFleet")}>
          {(fleet) => (
            <label>
              Initial location
              <select name="target">
                <option value="">Spare</option>
                {fleet.map((a) => (
                  <option value={a.id} key={a.id}>
                    {a.registration}
                  </option>
                ))}
              </select>
            </label>
          )}
        </Data>
      </Task>
    </section>
  );
}
function Part({ p, go }: { p: ComponentDetail; go: Go }) {
  return (
    <>
      <section>
        <div className="bar">
          <Badge s={p.status} />
          <button className="primary" onClick={() => go("Move", p.id)}>
            Install on…
          </button>
        </div>
        {identity(p)}
        <p>
          {location(p.location)} · {countLabel(p, p.obligations)}
        </p>
      </section>
      <h2>Obligations</h2>
      <Obligations items={p.obligations} go={go} edit />
      <div className="grid">
        <History items={p.movements} />
        <section>
          <h2>Compliance records</h2>
          {!p.compliance.length &&
            "Open an obligation above to record compliance."}
          {p.compliance.map((c) => (
            <p key={c.id}>
              {date(c.date)} · {c.adNumber} ({c.actionId}) ·{" "}
              {hours(c.componentHours)} ·{" "}
              {c.aircraftRegistration ?? "previous aircraft not recorded"}{" "}
              {c.jiraIssueKey && <IssueLink issueKey={c.jiraIssueKey} />}{" "}
              {c.method} {c.terminating && " · Terminating action"}
            </p>
          ))}
          <h3>Applicability</h3>
          {!p.applicability.length && "No manual decisions recorded."}
          {p.applicability.map((d, i) => (
            <p key={i}>
              {d.adNumber} {d.actionId} ·{" "}
              {d.applies ? "Applies" : "Does not apply"} · {d.note}
            </p>
          ))}
        </section>
      </div>
    </>
  );
}
function Install({
  aircraft,
  part,
  go,
}: {
  aircraft?: string;
  part?: string;
  go: Go;
}) {
  const [target, set] = useState(aircraft),
    [request, preview] = useState<Payload<"installComponent">>();
  const cancel = () =>
    aircraft ? go("Aircraft", aircraft) : go("Component", part);
  if (request)
    return (
      <Data load={() => api("previewInstall", request)}>
        {(p) => (
          <>
            <div className="hero">
              <small>INHERITANCE PREVIEW · {date(request.date)}</small>
              <h2>
                {readable(p.summary)
                  .replace(
                    `Installing it changes ${p.target.registration} from ${p.statusBefore} to ${p.statusAfter}.`,
                    `${p.target.registration}: ${statusNames[p.statusBefore]} → ${statusNames[p.statusAfter]}.`,
                  )
                  .replace(
                    `stays ${p.statusAfter}.`,
                    `stays ${statusNames[p.statusAfter]}.`,
                  )}
              </h2>
              <div className="grid">
                <section>
                  <small>FROM · {location(p.from)}</small>
                  <h2>
                    {partNames[p.component.kind]} {p.component.serial}
                  </h2>
                  {p.component.make} {p.component.model} ·{" "}
                  {hours(p.component.totalHours)}
                </section>
                <section>
                  <small>TO · {p.target.registration}</small>
                  <h2>
                    <Badge s={p.statusBefore} /> → <Badge s={p.statusAfter} />
                  </h2>
                  After installation
                </section>
              </div>
            </div>
            {p.recordsGaps.map((g, i) => (
              <p className="box block" key={i}>
                <b>
                  ⊘{" "}
                  <abbr title="Compliance history is incomplete">
                    Records gap
                  </abbr>{" "}
                  · {g.adNumber}
                </b>{" "}
                {readable(g.message)}
              </p>
            ))}
            <h2>Obligations moving with this part</h2>
            <Obligations items={p.broughtObligations} go={go} />
            <div className="row">
              <button onClick={() => preview(undefined)}>Cancel</button>
              <Task
                label="Confirm installation"
                run={() => api("installComponent", request)}
                done={(a) =>
                  go(
                    "Aircraft",
                    a.id,
                    "Installed " + p.component.serial + " on " + a.registration,
                  )
                }
              />
            </div>
          </>
        )}
      </Data>
    );
  return (
    <section>
      <div className="bar">
        <h1>Install component</h1>
        <button onClick={cancel}>Cancel</button>
      </div>
      <Data load={() => api("getFleet")}>
        {(fleet) => (
          <label>
            Destination
            <select
              disabled={!!aircraft}
              value={target ?? ""}
              onChange={(e) => set(e.target.value)}
            >
              <option value="">Choose aircraft…</option>
              {fleet.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.registration}
                </option>
              ))}
            </select>
            {!fleet.length && (
              <button onClick={() => go("Add aircraft")}>Add aircraft</button>
            )}
          </label>
        )}
      </Data>
      {target && (
        <Data key={target} load={() => api("getAircraft", { id: target })}>
          {(a) => (
            <Data
              load={() =>
                api("listComponents", { location: part ? "all" : "spare" })
              }
            >
              {(parts) => {
                const options = parts.filter((p) => !part || p.id === part);
                if (part && a.components.some((p) => p.id === part))
                  return (
                    <p>Already installed here. Choose another aircraft.</p>
                  );
                return options.length ? (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const f = new FormData(e.currentTarget);
                      preview({
                        aircraftId: a.id,
                        componentId: String(f.get("part")),
                        replaceComponentId: String(f.get("old")) || undefined,
                        date: String(f.get("date")),
                      });
                    }}
                  >
                    <label>
                      Incoming component
                      <select required name="part">
                        {options.map((p) => (
                          <option key={p.id} value={p.id}>
                            {partNames[p.kind]} · {p.serial} · {p.model} ·{" "}
                            {location(p.location)}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Replace on {a.registration}
                      <select name="old">
                        <option value="">No removal</option>
                        {a.components.map((p) => (
                          <option key={p.id} value={p.id}>
                            {partNames[p.kind]} · {p.serial}
                          </option>
                        ))}
                      </select>
                    </label>
                    <Field type="date" name="date" label="Installation date" />
                    <p>Changes take effect at the end of the day.</p>
                    <button className="primary">Preview installation →</button>
                  </form>
                ) : (
                  <p>
                    No spares in stores.{" "}
                    <button onClick={() => go("Add component")}>
                      Add component
                    </button>
                  </p>
                );
              }}
            </Data>
          )}
        </Data>
      )}
    </section>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
