/// <reference types="vite/client" />
import { useEffect, useState, type ReactNode } from "react";
import type { call } from "../../../shared/client";
import type {
  Result,
  Status,
  ComponentKind,
  ObligationStatus,
  Obligation,
  DispatchVerdict,
} from "../../../shared/contract";
import { durationMessage } from "./dispatch";
import { TaskLink } from "./tasks";
import "./style.css";

export const USE_MOCKS =
  import.meta.env.DEV && import.meta.env.VITE_MOCKS === "1";
export const api: typeof call = USE_MOCKS
  ? (await import("./samples")).sample
  : (await import("../../../shared/client")).call;
if (!USE_MOCKS)
  (await import("@forge/bridge")).view.theme.enable().catch(console.warn);
export const partNames: Record<ComponentKind, string> = {
  engine: "Engine",
  propeller: "Propeller",
  appliance: "Appliance",
  airframe: "Airframe",
};
export const today = () => new Date().toISOString().slice(0, 10);
export const hours = (n: number | null) =>
  n == null ? "Unknown" : n.toFixed(1) + " h";
const calendar = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});
export function formatDate(s: string) {
  const d = new Date(s.slice(0, 10) + "T00:00Z");
  return Number.isNaN(d.getTime())
    ? "Unknown"
    : calendar.format(d).replace("Sept ", "Sep ");
}
export function date(s: string | null) {
  return s ? <time dateTime={s}>{formatDate(s)}</time> : "Unknown";
}
// AD identifiers can look exactly like dates. Never rewrite a directive number.
export function readable(text: string) {
  return text.replace(/\b(?:AD\s+)?\d{4}-\d{2}-\d{2}\b/gi, (token) =>
    /^AD/i.test(token) ? token : formatDate(token),
  );
}
export function CalendarInput({
  value,
  name,
  required,
  onChange,
  label,
}: {
  value: string;
  name?: string;
  required?: boolean;
  onChange?: (next: string) => void;
  label: string;
}) {
  const [local, set] = useState(value);
  const current = onChange ? value : local;
  return (
    <span className="calendar">
      <input
        aria-label={label}
        type="date"
        name={name}
        required={required}
        value={current}
        onChange={(e) => {
          set(e.target.value);
          onChange?.(e.target.value);
        }}
      />
      <span aria-hidden="true">
        {current ? formatDate(current) : "Choose date"}
      </span>
    </span>
  );
}
export const statusNames: Record<Status, string> = {
  ok: "Airworthy",
  attention: "Attention",
  grounded: "Grounded",
  unknown: "Needs review",
};
export const labels = {
  ok: "✓ " + statusNames.ok,
  attention: "△ " + statusNames.attention,
  grounded: "⊘ " + statusNames.grounded,
  unknown: "? " + statusNames.unknown,
  overdue: "⊘ Overdue",
  due_soon: "△ Due soon",
  complied: "✓ Recorded",
};
export function Badge({ s }: { s: Status | ObligationStatus }) {
  return <span className={"badge " + s}>{labels[s]}</span>;
}
export function Loading() {
  return (
    <div role="status" className="loading">
      Loading…
    </div>
  );
}
export function Failure({ error, code }: { error: string; code?: string }) {
  return (
    <div className="box block" role="alert">
      <b>{code?.replaceAll("_", " ")}</b> {readable(error)}
    </div>
  );
}
export function Data<T>({
  load,
  children,
  poll,
  loading = <Loading />,
}: {
  loading?: ReactNode;
  load: () => Promise<Result<T>>;
  children: (data: T) => ReactNode;
  poll?: (data: T) => boolean;
}) {
  const [result, set] = useState<Result<T>>(),
    [attempt, retry] = useState(0);
  useEffect(() => {
    let live = true,
      timer: number;
    async function run() {
      try {
        const r = await load();
        if (!live) return;
        set(r);
        if (r.ok && poll?.(r.data)) timer = window.setTimeout(run, 2000);
      } catch (e) {
        if (live) set({ ok: false, error: String(e) });
      }
    }
    run();
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [attempt]);
  return !result ? (
    <>{loading}</>
  ) : result.ok ? (
    <>{children(result.data)}</>
  ) : (
    <>
      <Failure {...result} />
      <button
        onClick={() => {
          set(undefined);
          retry(attempt + 1);
        }}
      >
        Retry
      </button>
    </>
  );
}
export type Values = (key: string) => string;
export function Task<T>({
  run,
  done,
  label,
  children,
  disabled = false,
  change,
}: {
  run: (v: Values) => Promise<Result<T>>;
  done: (v: T) => void;
  label: string;
  children?: ReactNode;
  disabled?: boolean;
  change?: () => void;
}) {
  const [busy, set] = useState(false),
    [err, fail] = useState<Extract<Result<T>, { ok: false }>>();
  return (
    <form
      onChange={change}
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy || disabled) return;
        const data = new FormData(e.currentTarget);
        set(true);
        fail(undefined);
        try {
          const r = await run((k) => String(data.get(k) ?? "").trim());
          if (r.ok) done(r.data);
          else fail(r);
        } catch (e) {
          fail({ ok: false, error: String(e) });
        } finally {
          set(false);
        }
      }}
    >
      <fieldset disabled={busy}>
        {children}
        {err && <Failure {...err} />}
        <button disabled={disabled} className="primary">
          {busy ? "Working…" : err ? "Retry · " + label : label}
        </button>
      </fieldset>
    </form>
  );
}
export function Field({
  name,
  label,
  type = "text",
  optional,
  value,
  min = 0,
}: {
  name: string;
  label: string;
  type?: string;
  optional?: boolean;
  value?: string | number;
  min?: number;
}) {
  return (
    <label>
      {label}
      {type === "date" ? (
        <CalendarInput
          label={label}
          name={name}
          required={!optional}
          value={String(value ?? (optional ? "" : today()))}
        />
      ) : (
        <input
          name={name}
          type={type}
          min={type === "number" ? min : undefined}
          step={type === "number" ? "0.1" : undefined}
          required={!optional}
          defaultValue={value}
        />
      )}
    </label>
  );
}
export function Verdict({
  v,
  open,
}: {
  v: DispatchVerdict;
  open: (id: string, obligationId: string | null) => void;
}) {
  const duration = durationMessage(v);
  return (
    <section aria-live="polite">
      <div className={"hero " + (v.allowed ? "ok" : "block")}>
        <small>DISPATCH CHECK · {date(v.checkedAt)}</small>
        <h1>{v.allowed ? "✓ Cleared" : "⊘ Blocked"}</h1>
        {duration && <p>{duration}</p>}
        {v.needsReviewCount > 0 && (
          <p>
            {v.needsReviewCount}{" "}
            {v.needsReviewCount === 1 ? "obligation needs" : "obligations need"}{" "}
            review
          </p>
        )}
      </div>
      {v.reasons.map((r, i) => (
        <div key={i} className={"box " + r.severity}>
          <b>{r.severity === "warn" ? "△ Warning" : "⊘ Block"}</b>
          <p>{readable(r.message)}</p>
          {r.marginHoursAfterFlight != null && (
            <p>
              {r.marginHoursAfterFlight < 0 ? (
                <>
                  Exceeds limit by {hours(Math.abs(r.marginHoursAfterFlight))}
                </>
              ) : (
                <>Margin after flight · {hours(r.marginHoursAfterFlight)}</>
              )}
            </p>
          )}
          {r.componentId && (
            <button onClick={() => open(r.componentId!, r.obligationId)}>
              {r.severity === "block"
                ? "Record the inspection to clear"
                : "View component"}{" "}
              →
            </button>
          )}{" "}
          <TaskLink id={r.obligationId} />
        </div>
      ))}
    </section>
  );
}
export function Dispatch({
  id,
  open,
  checked,
}: {
  id?: string;
  open: (id: string, obligationId: string | null) => void;
  checked?: () => void;
}) {
  const [v, set] = useState<DispatchVerdict>();
  return (
    <>
      <Task
        label="Check dispatch"
        change={() => set(undefined)}
        run={(f) =>
          api("checkDispatch", {
            aircraftId: id,
            registration: f("registration") || undefined,
            plannedHours: +f("hours"),
            flightDate: f("date"),
          })
        }
        done={(x) => {
          set(x);
          checked?.();
        }}
      >
        <div className="row">
          {!id && <Field name="registration" label="Registration" />}
          <Field name="hours" label="Planned hours" type="number" />
          <Field name="date" label="Flight date" type="date" />
        </div>
      </Task>
      {v && <Verdict v={v} open={open} />}
    </>
  );
}

export function ComplianceForm({
  o,
  saved,
}: {
  o: Obligation;
  saved: () => void;
}) {
  const ids = {
    componentId: o.componentId,
    ruleId: o.ruleId,
    actionId: o.actionId,
  };
  return (
    <Task
      label="Save record"
      run={(f) =>
        api("recordCompliance", {
          ...ids,
          date: f("date"),
          componentHours: f("hours") ? +f("hours") : undefined,
          method: f("method") || undefined,
          terminating: !!f("end"),
        })
      }
      done={saved}
    >
      <Field name="date" label="Completed" type="date" />
      <Field
        name="hours"
        type="number"
        label="Part hours (optional)"
        optional
      />
      <Field name="method" label="Method (optional)" optional />
      <label>
        <input type="checkbox" name="end" /> Terminating action completed
      </label>
    </Task>
  );
}
