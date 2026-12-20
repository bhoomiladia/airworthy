import { useState } from "react";
import type { Capabilities } from "../../../shared/contract";
import { api, Data, Task, Field } from "./ui";
import { Seed, type Go } from "./main";
export const disclaimer =
  "Airworthy assists record-keeping. It does not determine airworthiness. AD applicability and compliance must be confirmed by appropriately certificated personnel.";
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
              <p className="box ok">
                ✓ Validator installed. Verify the booking transition before
                relying on enforcement.
              </p>
            ) : (
              <p className="box warn">
                △ Validator unavailable. Run a manual dispatch check before
                booking.
              </p>
            )}
            {/* TODO(backend) Replace provisional guide once M4 instructions arrive. */}
            <ol>
              <li>Choose a company-managed Jira project.</li>
              <li>
                {c.validatorInstalled ? "Add" : "Once installed, add"}{" "}
                “Airworthy — aircraft must be airworthy” to the booking
                transition and publish the workflow.
              </li>
              <li>
                Add booking labels such as aw-aircraft-N734AW and aw-hours-6.5.
                Check the issue panel.
              </li>
            </ol>
          </section>
        </div>
        <div>
          <section>
            <h2>Project and thresholds</h2>
            <Data load={() => api("getSettings")}>
              {(s) => (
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
                      done={() => go("Setup", "", "Settings saved")}
                    >
                      <label>
                        Compliance and bookings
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
                      {ps.find(
                        (p) => p.key === (project ?? s.complianceProjectKey),
                      )?.companyManaged === false && (
                        <p className="box warn">
                          Validator requires a company-managed project.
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
              )}
            </Data>
          </section>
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
