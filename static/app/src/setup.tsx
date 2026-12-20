import { useState } from "react";
import { IssueLink, rememberTasks } from "./tasks";
import type { Capabilities, TaskSyncResult } from "../../../shared/contract";
import { api, Data, Task, Field, date } from "./ui";
import { Seed, type Go } from "./main";
export const disclaimer =
  "Airworthy assists record-keeping. It does not determine airworthiness. AD applicability and compliance must be confirmed by appropriately certificated personnel.";
function SyncReport({ result }: { result: TaskSyncResult }) {
  return (
    <div role="status" className="line">
      <b>
        {result.created.length} created · {result.alreadyTracked} skipped
      </b>
      {result.alreadyTracked > 0 && (
        <p>Skipped obligations already have Jira tasks.</p>
      )}
      {result.skippedReason && (
        <p className="box warn">{result.skippedReason}</p>
      )}
      {result.created.map((t) => (
        <p key={t.issueKey}>
          <IssueLink issueKey={t.issueKey} /> {t.summary}
        </p>
      ))}
      {result.failed.length > 0 && (
        <div className="box block">
          <b>{result.failed.length} failed</b>
          {result.failed.map((t) => (
            <p key={t.obligationId}>{t.error}</p>
          ))}
        </div>
      )}
      {result.remaining > 0 && (
        <p>
          {result.remaining} remaining.{" "}
          {result.skippedReason
            ? "Resolve the issue above and try again."
            : "The rest are being created in the background."}
        </p>
      )}
    </div>
  );
}
function ComplianceTasks({
  saved,
  changed,
}: {
  saved: string | null;
  changed: boolean;
}) {
  const [result, report] = useState<TaskSyncResult>();
  return (
    <section>
      <h2>Compliance tasks</h2>
      <p>
        {saved ? (
          <>
            Create missing Jira tasks in <b>{saved}</b> for applicable actions
            on approved ADs.
          </>
        ) : (
          "Choose and save a compliance project first."
        )}
      </p>
      {changed && (
        <p className="box warn">
          Save the project change before creating tasks.
        </p>
      )}
      <Task
        label="Create compliance tasks"
        disabled={changed || !saved}
        run={() => {
          report(undefined);
          return api("syncComplianceTasks");
        }}
        done={(r) => {
          rememberTasks(r);
          report(r);
        }}
      />
      {result && <SyncReport result={result} />}
    </section>
  );
}
export function Setup({
  c,
  go,
  checked,
}: {
  c: Capabilities;
  go: Go;
  checked: boolean;
}) {
  const [project, pick] = useState<string>();
  return (
    <>
      <h1>Setup</h1>
      <div className="grid">
        <div>
          <section>
            <h2>Get started</h2>
            <Data load={() => api("getFleet")}>
              {(fleet) => (
                <Data load={() => api("listComponents", { kind: "engine" })}>
                  {(parts) => (
                    <Data load={() => api("listRules", {})}>
                      {(rules) => (
                        <ol>
                          {[
                            "Add aircraft",
                            "Add engine",
                            "Import an AD",
                            "Approve a rule",
                            "Check dispatch this session",
                          ].map((title, i) => (
                            <li key={i}>
                              <button
                                className="link"
                                onClick={() =>
                                  go(
                                    [
                                      "Add aircraft",
                                      "Add component",
                                      "ADs",
                                      "ADs",
                                      fleet.length ? "Check dispatch" : "Fleet",
                                    ][i],
                                    i === 4 ? fleet[0]?.id : undefined,
                                  )
                                }
                              >
                                {[
                                  fleet.length,
                                  parts.some((p) => p.kind === "engine"),
                                  rules.length,
                                  rules.some((r) => r.status === "approved"),
                                  checked,
                                ][i]
                                  ? "✓"
                                  : "○"}{" "}
                                {title}
                              </button>
                            </li>
                          ))}
                        </ol>
                      )}
                    </Data>
                  )}
                </Data>
              )}
            </Data>
          </section>
          <section>
            <h2>Demo fleet</h2>
            <Seed go={go} />
            {c.demoSeeded && (
              <details>
                <summary>Reset demo</summary>
                <p>Remove demo records only. You can load them again.</p>
                <Task
                  label="Confirm reset"
                  run={() => api("resetDemo")}
                  done={() => go("Fleet", "", "Demo removed")}
                />
              </details>
            )}
          </section>
          <section>
            <h2>Workflow validator</h2>
            {c.validatorInstalled ? (
              <>
                <p className="box ok">
                  ✓ Validator available. Add it to your booking workflow using
                  the steps below.
                </p>
                <ol>
                  <li>
                    In {c.complianceProjectKey ?? "your space"}:{" "}
                    <b>Space settings</b> (bottom of the left sidebar; "Project
                    settings" on some sites) <b>→ Workflows</b>.
                  </li>
                  <li>
                    Click the <b>pencil (Edit)</b> icon on the workflow used by{" "}
                    <b>Task</b>. It must open the <b>new workflow editor</b> (a
                    diagram with a side panel). If you get the old editor, use
                    its "new editor" toggle: Forge validators can only be added
                    in the new editor. If Jira offers to convert a simplified
                    workflow, accept.
                  </li>
                  <li>
                    <b>
                      Add status → <code>Dispatched</code>
                    </b>{" "}
                    (a new status; category "In progress" is fine).
                  </li>
                  <li>
                    <b>Add transition</b>: From <b>Any status</b>, To{" "}
                    <b>Dispatched</b>, Name{" "}
                    <b>
                      <code>Dispatch</code>
                    </b>
                    .
                  </li>
                  <li>
                    Select the <b>Dispatch</b> transition →{" "}
                    <b>
                      Rules → Add rule → Validate details → "Airworthy —
                      aircraft must be airworthy" → Add
                    </b>
                    . It has no settings.
                  </li>
                  <li>
                    <b>Update workflow</b> (top right) and accept the default
                    status mapping if asked.
                  </li>
                </ol>
                <p>
                  Example booking labels · <code>aw-aircraft-N734AW</code> and{" "}
                  <code>aw-hours-6.5</code>
                </p>
              </>
            ) : (
              <p className="box warn">
                △ Validator unavailable. Run a manual dispatch check before
                booking.
              </p>
            )}
          </section>
          <section>
            <h2>Last daily check</h2>
            {c.lastDailyRun ? (
              <>
                <p>
                  {date(c.lastDailyRun.at)} · {c.lastDailyRun.imported.length}{" "}
                  new ADs ·{" "}
                  {c.lastDailyRun.tasks
                    ? c.lastDailyRun.tasks.created.length + " tasks created"
                    : "Task sync unavailable"}
                </p>
                {c.lastDailyRun.deferred > 0 && (
                  <p>{c.lastDailyRun.deferred} deferred to the next check.</p>
                )}
                {c.lastDailyRun.tasks && (
                  <details>
                    <summary>Task report</summary>
                    <SyncReport result={c.lastDailyRun.tasks} />
                  </details>
                )}
                {c.lastDailyRun.errors.map((error, i) => (
                  <p className="box block" key={i}>
                    {error}
                  </p>
                ))}
              </>
            ) : (
              "No daily check recorded yet."
            )}
          </section>
        </div>
        <div>
          <Data load={() => api("getSettings")}>
            {(s) => (
              <>
                <section>
                  <h2>Project and thresholds</h2>
                  <Data load={() => api("listProjects")}>
                    {(ps) => (
                      <Task
                        label="Save settings"
                        run={(f) =>
                          api("saveSettings", {
                            complianceProjectKey: f("project") || null,
                            dueSoonHours: +f("hours"),
                            dueSoonDays: +f("days"),
                            nextAnnualMonths: +f("months"),
                            autoApproveVerified: !!f("auto"),
                          })
                        }
                        done={(saved) =>
                          go(
                            "Setup",
                            "",
                            "Settings saved" +
                              (saved.complianceProjectKey
                                ? " · " + saved.complianceProjectKey
                                : ""),
                          )
                        }
                      >
                        <label>
                          Compliance project
                          <select
                            name="project"
                            value={project ?? s.complianceProjectKey ?? ""}
                            onChange={(e) => pick(e.target.value)}
                          >
                            <option value="">No project</option>
                            {s.complianceProjectKey &&
                              !ps.some(
                                (p) => p.key === s.complianceProjectKey,
                              ) && <option>{s.complianceProjectKey}</option>}
                            {ps.map((p) => (
                              <option key={p.key} value={p.key}>
                                {p.key} · {p.name}
                              </option>
                            ))}
                          </select>
                        </label>
                        {!ps.length && !s.complianceProjectKey ? (
                          <p>
                            No projects are available. Create a Jira space or
                            ask for access, then reopen Setup.
                          </p>
                        ) : !s.complianceProjectKey && !project ? (
                          <p>
                            Choose where Jira should create compliance tasks,
                            then select Save settings.
                          </p>
                        ) : null}
                        {ps.find(
                          (p) => p.key === (project ?? s.complianceProjectKey),
                        )?.companyManaged === false && (
                          <p className="box warn">
                            Team-managed project. Configure the validator in
                            Project settings → Workflow.
                          </p>
                        )}
                        <Field
                          name="hours"
                          label="Due soon · hours"
                          type="number"
                          value={s.dueSoonHours}
                        />
                        <Field
                          name="days"
                          label="Due soon · days"
                          type="number"
                          value={s.dueSoonDays}
                        />
                        <Field
                          name="months"
                          label="Next annual · months"
                          type="number"
                          min={1}
                          value={s.nextAnnualMonths}
                        />
                        <label>
                          <input
                            name="auto"
                            type="checkbox"
                            defaultChecked={s.autoApproveVerified}
                          />{" "}
                          Automatically approve verified rules
                        </label>
                      </Task>
                    )}
                  </Data>
                </section>
                <ComplianceTasks
                  saved={s.complianceProjectKey}
                  changed={
                    project !== undefined &&
                    project !== (s.complianceProjectKey ?? "")
                  }
                />
              </>
            )}
          </Data>
          <section>
            <h2>About Airworthy</h2>
            <p>
              Only public Federal Register data is fetched. Your data stays in
              Atlassian.
            </p>
            {disclaimer}
          </section>
        </div>
      </div>
    </>
  );
}
