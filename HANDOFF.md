# HANDOFF.md — backend → frontend

> Final backend state, 2026-12-20. Judge-facing docs: [README.md](README.md) (setup guide and walkthrough) and [SUBMISSION.md](SUBMISSION.md) (Devpost draft).

## 0. Final state

Privacy policy: [PRIVACY.md](PRIVACY.md).

**Deployed**
- **Production (current):** app version **3.2.0**, deployed 2026-12-21 from commit **`8433094`**, tag **`v1.0.2-submission`** (docs commit on top). Bug fix found on the fresh site: a booking labelled `aw-hours-7h` (AWD-5) was read as having no planned hours, so a 7 h flight on N734AW after the swap was checked as 0 h and dispatched. Now a trailing `h` is accepted (`aw-hours-7h`, `aw-hours-6.5h`), and any other `aw-hours-` label that can't be read blocks both the validator and the issue panel with "couldn't read planned hours from label 'aw-hours-…': use e.g. aw-hours-7" (validator message prefixed "Airworthy: "). Fix in `src/jira/labels.ts`, the shared parser; tests in `labels.test.ts`, `validator.test.ts`, `dispatch.test.ts` (267 passing, 1 placeholder skipped). Same scopes and egress; minor version, both production installs updated automatically. Re-test on the fresh site: relabel AWD-5 and transition it.
- **Production (3.1.0):** deployed from commit **`45907e4`**, tag **`v1.0.1-submission`**. The only change since 3.0.0 is the new logo: app header, Apps-menu icon (`icon: resource:main;icon.svg`, new) and issue-panel icon; assets in `assets/logo/`. Same scopes and egress; a minor version, so both production installs (airworthy-judge-test, one-atlas-e4o9r) updated automatically.
- **Production (first release):** app version **3.0.0**, deployed 2026-12-20 from commit **`96722b8`** with both UI bundles rebuilt from that clean tree. That includes all frontend work through `236147a` (final UI `ee8cf9b`). Tag **`v1.0-submission`** is the docs commit on top; it changes no code. Scopes: `read:jira-work`, `write:jira-work` (`read:jira-user` was removed; removing a scope made this a major version). Egress: `www.federalregister.gov` only. Production has no environment variables. The earlier `backend-handoff` tag (`01e6898`, v2.0.0) is kept for history.
- **Commit IDs:** the history was rewritten after the release to drop co-author trailers (same trees and dates). Code commit `96722b8` was `61bd876` before the rewrite; the tag `v1.0-submission` message still names the old ID.
- **Development** was not redeployed for the release: it still declares `read:jira-user`. Otherwise its code matches production.
- **Development data** (one-atlas-e4o9r): demo seeded, compliance project **AWD** with tasks AWD-1…AWD-4.
- **Production install:** installed on one-atlas-e4o9r.atlassian.net on 2026-12-20 at v2.0.0, upgraded to 3.0.0 after the release deploy (up to date). The production Fleet opened with empty data. The existing AWD validator checks documented below were on development.

**Verified**
- **Real Jira** (dev site, AWD workflow with the validator): AWD-8 (N734AW, 7 h) was blocked with the expected reason, AWD-9 (N734AW, 5 h) dispatched, and an N561AW booking was blocked by the records gap.
- **Live on the dev site:** compliance tasks (created once, idempotent on a second run), the daily trigger, Federal Register import plus LLM extraction (AD 2013-21-02: 10/10 verified; AD 2009-10-09: 12 verified, 3 failed), and acknowledged coverage warnings on the demo AD.
- **Tests:** 267 passing in 28 files (1 placeholder skipped), including the fixture tests for the verified demo AD. Engine coverage 98.97 % statements, 95.46 % branches, 100 % functions and lines. Includes empty-site tests.

**Known limitations** (none block the demo)
- **EVAL targets: 1 of 13 targets verified (the demo AD); the rest are drafts.** 2010-3113 was verified by the team on 2026-12-21; its fixture tests (DSL parse, every quote grounded) now run and pass. The other 12 targets have `verifiedBy: null`, so their fixture tests are skipped. Prompt improvements found by the eval are not applied (§8).
- **Workflow validator:** Forge preview module, added only in the **new workflow editor**. A labelled booking that Airworthy cannot check is blocked ("could not check" / "could not read the labels"). No `aw-hours-` label → checked for 0 h, so only overdue items and records gaps block. Forge cannot report whether an admin attached the validator.
- **Compliance tasks:** one issue per (part, rule, action), ever. The aircraft label is not updated when the part moves, and the task is not closed when compliance is recorded. Claims survive `resetDemo`. The app must be able to create issues in the chosen project.
- **Daily trigger:** at most 5 imports a run (Forge LLM's $1/hour quota for non-paid apps). It imports only ADs whose title names a fleet make; the first run looks back 14 days.
- **Coverage check:** does not scan dates, single serials, serial tables or propeller-style model names.
- **Engine:** event-based timing ("at the next oil change") is always "Needs review"; "next annual" is approximated.
- **Mocks:** `getCapabilities.json` predates `complianceTaskKeys`. The `listProjects`, `importAd` and `dispatchForIssue` examples come from earlier captures or the docs. The capture trigger is removed (restore from `b1b3903` to recapture).
- **Issue panel:** conflicting labels render a red Blocked verdict (§11.6); deployed in 3.0.0.
- **Personal-data reporting (follow-up, no code yet):** the distribution form declares "Stores personal data: Yes" (Atlassian account IDs in Forge SQL: rule approvals, applicability decisions, coverage acknowledgements). Atlassian expects apps that store account IDs to handle closed accounts. Small, safe follow-up: a scheduled job that sends the stored account IDs to Atlassian's personal-data reporting API and, for closed accounts, replaces the ID with a "closed account" marker (not null: the review screen shows a null acknowledger as "demo seed"). Not done for the submission.
- Not eligible for "Runs on Atlassian", because of the Federal Register egress.

## 0a. Fresh-site test of the production release (2026-12-21)

- **Site:** https://airworthy-judge-test.atlassian.net, a new free developer site (Jira, Confluence, Service Collection), separate from one-atlas-e4o9r.
- **Build:** production app version 3.0.0 (code `96722b8`, tag `v1.0-submission`), installed from the distribution link.
- **Distribution:** Sharing with anyone. Company: XCoded. Support: bhoomiladia99@gmail.com. Privacy policy: https://github.com/bhoomiladia/airworthy/blob/main/PRIVACY.md. Stores personal data: Yes. Product: Jira.
- **Installation link:** in [SUBMISSION.md](SUBMISSION.md#installation-link).
- **Consent screen:** `read:jira-work`, `write:jira-work`, egress to `www.federalregister.gov`. Atlassian's generic wording says the app "shares personal data" with that host. README, PRIVACY.md and SUBMISSION.md now say exactly what is sent (checked in `src/fedreg/client.ts` and `forgeFetch.ts`: a manufacturer name or a document number, a fixed User-Agent, read-only GET, no body).

| README step | Result | README edit |
|---|---|---|
| 1. Install from the link | ✅ Pass | none |
| Before you start | added | New section: on a site with Service Collection, Jira redirects to "Welcome to Service Collection" until a service space exists. Create a throwaway one. |
| 2. Create the AWD space | ✅ Pass after fix | Exact path: `/jira/projects` → Create → Software development → Kanban (card labelled Jira) → Company-managed. The picker opens on Service management. |
| 3. Workflow: Dispatched status, Dispatch transition, Airworthy validator | ✅ Pass | none |
| 4. Setup: AWD, Load demo fleet, Create compliance tasks | ✅ Pass | none |
| 5.1 Swap prop 776120 onto N734AW (preview 6.0 h) | ✅ Pass | none |
| 5.2 N734AW + 7 h → Dispatch refused | ✅ Pass | Message exactly as in README (AWD-6). |
| 5.3 N734AW + 5 h → Dispatched | ✅ Pass | none |
| 5.4 N561AW → refused by the records gap | ✅ Pass | none ("Propeller 803377: AD 2010-04-05 (n) is overdue (records gap: enter last inspection to clear).") |
| 5.5 Issue panel shows the same verdict | ✅ Pass after fix | How to open it: the Apps (grid) icon next to the issue title → Airworthy dispatch check. |

- **Preview module (workflow validator) from the distributed app:** works. It appeared in the new workflow editor's rule list. Production logs: `validator AWD-6: block`, `AWD-7: pass`, `AWD-8: block`, no errors.
- **Code issues found:** none. No code change or redeploy was needed for the walkthrough.
- **Screenshot:** `screenshots/devpost/04-jira-refused.png` (the refusal toast, 660 × 304; local, gitignored).
- **README fixes:** `39399b2`, `94e58e5`, `9a7ca4e`. Production code is unchanged at `96722b8`, so `v1.0-submission` remains the deployed code. The logo release followed as 3.1.0, `v1.0.1-submission` (§0).

## 1. Status

| Area | State | Notes |
|---|---|---|
| Repo scaffold, workspaces, typecheck | ✅ | `npm test`, `npm run typecheck`, `npm run build:ui`, `npm run lint` (forge lint) |
| Federal Register API reachable | ✅ | Verified from Forge on the dev site: 200 in ~220 ms. |
| Forge LLM call | ✅ | `claude-sonnet-5-5` on the dev site: ~1 s for a short prompt. |
| Deploy + install on dev site | ✅ | `one-atlas-e4o9r.atlassian.net`. App: Apps → Airworthy. |
| AD fixtures | ✅ 13 | 12 + the demo AD (FR 2010-3113). **1 of 13 verified (2010-3113); the rest are drafts until a team member sets `verifiedBy`.** |
| DSL | ✅ frozen | `DSL_VERSION = '1.0.0'`. |
| Engine (`packages/engine`) | ✅ | 128 tests in the repo (engine, Federal Register filter, labels, demo data). Engine coverage: 99.0% statements, 95.5% branches, 100% functions and lines. |
| Forge SQL schema + repository | ✅ | `src/db/`. 10 tables, migrations run on first call. Demo rows carry `is_demo = 1`. |
| Demo seed / reset | ✅ | `seedDemo` / `resetDemo` (moved from M4 to M2). Idempotent; never touches non-demo rows. |
| `mocks/*.json` | ✅ | 22 resolvers, captured from the live seeded site. Recaptured 2026-12-20 at the end of M3 (`npm run mocks:capture` through the temporary eval trigger, then `scripts/split-mocks.ts`): current records-gap strings, the 100 h prop `ok`, `maxDispatchHours` / `blockedAtAnyHours` on every dispatch mock. `listProjects` and `importAd` are from the earlier dev-console capture. Not hand-written. |

**Resolver status** (every resolver returns `Result<T>`, never throws):

| Resolver | State | Notes |
|---|---|---|
| `getCapabilities` | ✅ | LLM via `@forge/llm list()` and Federal Register ping, each with a 4 s timeout. `validatorInstalled` is always `true` (the module ships with the app). |
| `getSettings`, `saveSettings` | ✅ | `saveSettings` validates: project key `^[A-Z][A-Z0-9_]{1,9}$`, `dueSoonHours` 0–200, `dueSoonDays` 0–365, `nextAnnualMonths` 1–24. Unknown keys → `VALIDATION`. |
| `listProjects` | ✅ | `asUser`. `companyManaged` = Jira `style === 'classic'`. |
| `getFleet`, `getAircraft`, `createAircraft`, `logFlight` | ✅ | |
| `listComponents`, `getComponent`, `createComponent` | ✅ | `createComponent` with `installOnAircraftId` also writes the install event at `asOfDate`. |
| `previewInstall`, `installComponent`, `removeComponent` | ✅ | `replaceComponentId` = swap (old part removed the same day). Installing a part that sits on another aircraft moves it. |
| `recordCompliance`, `setApplicability` | ✅ | `componentHours` defaults to the engine's computed hours on that date. |
| `checkDispatch` | ✅ | By `aircraftId` or `registration`. `flightDate` defaults to today (UTC). |
| `dispatchForIssue` | ✅ | Reads the issue's labels `asUser` (`aw-aircraft-N734AW`, `aw-hours-2.5`). Missing labels → `allowed: true` with a warning reason. |
| `listRules`, `getRule`, `searchFedReg` | ✅ | `searchFedReg` sets `alreadyImported`. |
| `importAd`, `updateRule`, `approveRule`, `rejectRule` | ✅ deployed; `importAd` + `rejectRule` live-verified, `updateRule` / `approveRule` unit-tested only | M3. `importAd` takes `{ frDocumentNumber }` (fetched from the Federal Register, cached by number) or `{ pastedText, title?, effectiveDate? }`, stores the AD and queues extraction; it returns at once. `updateRule` marks changed leaves `human`. `approveRule` refuses failed fields unless `overrideFailed: true`. `rejectRule` works from any state except queued/extracting. Unit-tested with a fake LLM. Live on the dev site: Federal Register import + extraction of AD 2013-21-02 and AD 2009-10-09 (§7), and rejecting earlier AD 2009-10-09 rules. `updateRule` / `approveRule` need a user (approvedBy = accountId), so their first live run is through the UI. |
| `syncComplianceTasks` (ADDED) | ✅ live-verified | Creates missing Jira compliance tasks now (15 s budget; the queue finishes the rest). Returns `TaskSyncResult`. Also runs in the background after `approveRule` and in the daily trigger. Without `complianceProjectKey` it creates nothing and says why (`skippedReason`). Unit-tested (idempotency, concurrent claims, refused creates, fields missing from the create screen, time budget). Live on the dev site with compliance project **AWD** (company-managed): the first run created AWD-1…AWD-4 (one per demo propeller; AD 2010-04-05 (n)), and the second run created none (`alreadyTracked: 4`). AWD-1 (N561AW) is due today (overdue) with labels `airworthy aw-aircraft-N561AW`. AWD-2 (the spare) has no due date and no aircraft label. |
| Workflow validator | ✅ deployed, handler live-verified | Live on the dev site with the real handler and database: AWD-1 (stored label `aw-aircraft-N561AW`) → blocked; AWD-4 (N734AW before the swap) → pass; N734AW after the swap, 7 h → blocked ("…interval would be exceeded by 1.0 h…"); 5 h → pass; N561AW → blocked (records gap); no `aw-aircraft-` label → pass; unreadable issue → blocked ("could not read the labels"). Not yet attached to a real Jira workflow (an admin step, §9). |
| Daily trigger | ✅ deployed, live-verified | Run on the dev site: searched Lycoming and McCauley, nothing new in the last 14 days (newest Lycoming AD 2026-11-09), tasks skipped (no compliance project). Summary in `getCapabilities().lastDailyRun`. |

## 2. How to run

```bash
npm install
npm test                       # engine + Federal Register filter tests (fixture tests run only for verified targets)
npm run test:cov               # with engine coverage
npm run fixtures:check         # sanity check of DRAFT fixture targets: parse + quotes grounded
npm run build:ui               # builds static/app/dist and static/panel/dist (required before deploy)
npx forge login                # use npx: on this machine `forge` on PATH is Foundry, not Atlassian Forge
npx forge register             # once; writes app.id into manifest.yml
npx forge deploy && npx forge install   # pick Jira + the dev site
npx forge tunnel               # live backend reload during development
```

The app appears in Jira under **Apps → Airworthy** (global page) and as the **Airworthy dispatch check** issue panel.

**Tooling note:** Forge CLI is pinned to 14.2.0 as a dev dependency. CLI 16.x needs Node ≥ 24.22.1, and this machine has 24.15.0. Upgrade Node to use the latest CLI.

## 3. Contract deviations

From BACKEND.md, after checking developer.atlassian.com (2026-12-20):

**Manifest**
- `consumer` points at a **function** (`function: extractConsumer`), not `resolver: {function, method}`. The handler is `(event, context)` with the payload in `event.body`.
- `extractConsumer` gets `timeoutSeconds: 600`, and `daily` gets 900 (the default is 55 s).
- `llm.model: [claude]` is correct. The model id is chosen per call: `claude-sonnet-5-5`. **`temperature` is not sent**, because Sonnet/Opus 5.x and Haiku 5.5 reject it.
- Workflow validator return contract: `{ result: boolean, errorMessage?: string }`. It is a Preview module and supports company-managed projects only by default.

**Database** (affects only backend code, not the contract)
- `JSON` columns become `TEXT`, because Forge SQL may drop JSON support and returns JSON as a string anyway.
- `ENUM` columns become `VARCHAR`, because the Forge SQL docs don't confirm ENUM. Values are validated in code.
- `DECIMAL` comes back as a string and is converted to a number in the repository layer.

**DSL additions** (driven by the real fixtures, made before the M1 freeze)
- `Threshold` adds `{ kind: 'beforeFurtherFlight' }` and `{ kind: 'event'; event: string }` ("at the next oil change").
- `Repeat` adds `event?: string` ("thereafter at every oil change").
- `serials` adds `suffixIn?: string[]`, where `''` means "no suffix" (e.g. Hartzell "non-suffix serial number hubs").
- `Action` adds `condition?: Grounded<string>`. The action applies only to some configurations, so the obligation is `unknown` until confirmed.
- Model strings may use a trailing `*` as a prefix wildcard: `O-320*` matches anything starting `O-320`, and `1A103/TCM*` matches `1A103/TCM6958`. Hartzell-style model patterns are matched literally by convention: `( )` means optional letters, and `(K,R)` means one of K/R.

**Contract additions in `shared/contract.ts` (all additive)**
- `Obligation.paragraph`: AD paragraph for display, e.g. `"(g)(1)"`.
- `Obligation.eventNote`: an undatable event that may move the due point, e.g. `"next oil change"`.
- `ComplianceRecordDTO.terminating` and `recordCompliance({ …, terminating? })`: the AD's terminating action was done, so the obligation is complied for good.
- `ComponentDetail.applicability: ApplicabilityDecisionDTO[]`.
- New resolver `setApplicability({ componentId, ruleId, actionId?, applies, note? }) → ComponentDetail`. Many real ADs depend on part numbers or SB tables the engine can't check, and this is how a human resolves an `unknown` match or a conditional action.
- Type helpers `Payload<K>` and `Response<K>`.
- `call()` in `shared/client.ts` also catches transport failures and returns `{ ok: false, code: 'UNAVAILABLE' }`.

**Engine semantics (decided in M1; the frontend should know them)**
- **Hours convention:** install and remove events take effect at the **end** of their day. A flight on day F counts for a part if the part was on that aircraft at the end of day F−1. Every anchor (component baseline, install/remove `componentHours`) is total hours at the end of its day. One rule, no same-day ambiguity.
- **Status roll-up order:** grounded > attention > unknown > ok.
- **Overdue:** hours used past the limit (`remainingHours < 0`) or the date passed (`remainingDays < 0`). Reaching the limit exactly is `due_soon`, and dispatch still allows a flight that ends exactly at the limit.
- **Before further flight:** overdue from the AD's effective date until complied. Dispatch blocks even 0 planned hours.
- **Unknown = "Needs review".** Status `unknown` (applicability unconfirmed, conditional action, rule awaiting review, event deadline). Show it as **Needs review**. In `checkDispatch` each one adds a warn reason `"<part>: Needs review — <reason>"`, `needsReviewCount` counts them, and `allowed` stays `true`.
- **Event thresholds always give `unknown`** ("at the next overhaul", "at every oil change"), whether the event stands alone, sits next to a number, or is the repeat. `dueHours`, `dueDate`, `remainingHours`, `remainingDays` and `forecastDate` are all `null`; `eventNote` holds the event, and the reason quotes the AD: `AD …: [last done D; ]the AD says "…". Airworthy cannot date "…" — confirm manually.` The engine never computes a date from an event.
- **Records gap** (rule refined in M3's first commit). Applies to a part with confirmed applicability, a **recurring** AD, **no compliance record**, and a history in Airworthy that starts **after** the AD's effective date, so its hours on that date are not recorded.
  - Those hours lie between (current hours − hours flown since the effective date) and current hours. Flights before the part's baseline are unknown, so in practice the range is [0, current hours].
  - The engine evaluates the first-inspection deadline across that whole range and takes the **earliest** (conservative, never optimistic).
  - **Not reached yet** → evaluated normally against that deadline. Reason example: `AD 2010-04-05 (n): first inspection due at 1,500 h (part has 100 h; earliest possible deadline, because its hours on 2010-03-10 are not recorded); 1400.0 h remaining.`
  - **Reached, or can't be bounded** (event deadline, or before further flight) → `overdue`, status grounded, **dispatch blocks**. Reason example: `AD 2010-04-05 (n): records gap: enter last inspection to clear. No compliance record, and the earliest possible first inspection was due at 1,500 h (part has 2,518.7 h).` Dispatch message: `"… is overdue (records gap: enter last inspection to clear)."` `previewInstall` lists these parts in `recordsGaps`.
  - If the part's history starts on or before the effective date, its hours on that date are known and the initial compliance time runs normally.
  - Demo: N561AW's prop (2,480 h) stays grounded, the spare keeps 6.0 h, and a newly created 100 h prop is `ok` (due at 1,500 h).
- **Due-soon margin warning:** `checkDispatch` adds a warn reason when the hours left after the planned flight are ≤ `dueSoonHours` (default 10): `"… X h left after this flight"`. Same for a date within `dueSoonDays`.
- **Utilization:** mean daily hours over the last 30 days. Only an aircraft with **no flight logs at all** falls back to 0.5 h/day (`utilizationIsFallback: true`). One that has logs but didn't fly recently has 0 h/day, so hour-based `forecastDate` is null.
- **Dates:** the engine takes `asOf` as an ISO date string (not a `Date`) and does all calendar math on day numbers, so there are no time-zone effects.

**DSL changes during M1:** none to the shape. The M0 additions below were final, and the DSL is frozen at `1.0.0`.

**Contract additions in M2 (additive)**
- `DispatchVerdict.needsReviewCount: number`.
- `DispatchVerdict.maxDispatchHours: number | null` and `DispatchVerdict.blockedAtAnyHours: boolean` (M3; no sentinel values). Both are computed by the engine with the same rules as `allowed`, and neither depends on the planned hours.
  - `blockedAtAnyHours: true`: no duration is allowed (an overdue item, records gap, calendar limit passed by `flightDate`, or a "whichever later" limit whose date has passed with hours already over). `maxDispatchHours` is then `null`. Check this flag first.
  - Otherwise `maxDispatchHours` is the largest planned hours still allowed on `flightDate` (tenths, rounded down), or `null` when no hour limit applies.
  - `dispatchForIssue` returns `null` + `false` when it couldn't check (no `aw-aircraft-` label, or an aircraft not in Airworthy).
  - Demo: N734AW after the swap → `6` / `false`; N561AW → `null` / `true`. Tested: for every planned value 0–10 h, `allowed ⇔ planned ≤ maxDispatchHours`.
- `previewInstall` / `installComponent` accept `replaceComponentId?`.
- **Coverage warnings (M3, additive):** `RuleDetail.coverageWarnings: CoverageWarning[]` and `RuleSummary.coverageWarningCount: number`. A `CoverageWarning` is a value the AD states in its applicability or compliance paragraphs that no rule field uses: `{ kind: 'number' | 'serialRange' | 'model' | 'paragraph', value, paragraph, context, span, reason }`, e.g. `serialRange` "170061 through 180501" in "(c) Applicability", or `paragraph` "(g)(2)" (a sub-paragraph requiring an action that no action covers). `span` points into `adText` for highlighting, like `quoteSpan`. Show them with the verification as review warnings, reason text "Value in AD not used by any field: …". They **never block `approveRule`** (no override needed); they stop auto-approval. `verification` itself is unchanged.
  - Storage: `ad_rule.verification_json` is now `{ fields, coverage }`; older rows (a plain array) get coverage computed on read.
  - Demo AD 2010-04-05 (seeded rule) shows 3 paragraph warnings: (f)(1), (g)(1), (g)(2). They are honest: the rule models one combined initial threshold plus the 750 h repeat; (f)(1) gives the same answer but is not quoted, and the 50 h grace for previously inspected propellers in (g) is not modelled (the rule is stricter there, never looser).
- **Coverage acknowledgements (additive):** each `CoverageWarning` has `key` and `acknowledgement: { note, by, at } | null`. New resolver `acknowledgeCoverage({ id, keys, note })` (`note: null` withdraws). An acknowledged warning stays in `coverageWarnings` but no longer counts in `coverageWarningCount` or stops auto-approval. Acknowledgements are kept through `updateRule` while the warning still exists. They are stored with the verification, **not** in the DSL: a DSL `conditionsNote` makes every match "may apply", which would turn the demo's obligations into Needs review.
  - Demo AD 2010-04-05 is seeded with its three warnings (f)(1), (g)(1), (g)(2) acknowledged (`by: null` = demo seed). The note: those branches are not modelled as separate actions; (f)(1) gives the same deadline; (g) gives previously inspected propellers up to 50 h extra that the rule does not, so the rule is stricter, never looser; record the earlier inspection as a compliance record for (n).
- Quote highlights (`quoteSpan`) now prefer the occurrence in the AD body: FAA preambles often repeat a rule sentence before the AD, and the highlight used to land there.
- Internal, capture script only: `createAircraft` / `createComponent` accept `__devDemo: true` to mark rows as demo data (removed by `resetDemo`). Frontend: don't use it.

**Contract additions in M4 (additive)**
- `syncComplianceTasks: [void, TaskSyncResult]`. `TaskSyncResult = { projectKey, created: { issueKey, obligationId, summary }[], alreadyTracked, failed: { obligationId, error }[], remaining, skippedReason }`. Show `skippedReason` when set (e.g. "No compliance project is set…"); `remaining > 0` means a background run is finishing the rest.
- `Capabilities.complianceTaskKeys: Record<string, string>`: obligation id (`componentId:ruleId:actionId`) → Jira issue key, for every task already created (claims still being created are left out), so task links survive reloads. Live on the dev site it holds AWD-1…AWD-4. `mocks/getCapabilities.json` predates the field: the capture trigger was removed at handoff, and mocks are never hand-written, so treat the field as optional in mock mode.
- `Capabilities.lastDailyRun: DailyRunSummary | null`, with `DailyRunSummary = { at, makes, imported, deferred, tasks: TaskSyncResult | null, errors }`.

**Compliance tasks (M4)**
- One Jira issue per (component × applicable action of an **approved** AD) whose status is ok, due soon or overdue. None for "Needs review" (`unknown`) or complied obligations.
- Summary `AD 2010-04-05 (n) — Propeller 776120`. The body has the engine's status line, the action, the AD's own words (quoted), where the part is, and the due date. Due date = forecast date, or today when overdue; none for a spare with no calendar limit. Labels `airworthy` + `aw-aircraft-<REG>` (installed parts only). Issue type "Task" when the project has it. Description, due date and labels are sent only if the project's create screen has those fields.
- Created **as the app**, most urgent first. Idempotent: `compliance_task` is claimed (INSERT IGNORE) before each create, so two runs never create the same issue; a refused create gives the claim back for the next run.
- One issue per triple, ever: a recurring action keeps its first issue, and Airworthy tracks the cycles. Claims survive `resetDemo` (demo ids are fixed), so a reseed does not duplicate the demo issues.
- When: after `approveRule` (background queue), daily, and on demand (`syncComplianceTasks`).

**Daily trigger (M4)**
- For each distinct component make: search the Federal Register, keep ADs published since the last run whose **title names the make**, import them oldest first (queued for extraction), at most **5 a run** (LLM quota). The rest wait for the next run. The first run looks back 14 days. Then it syncs compliance tasks.

**Demo change**
- The swap scene uses a spare **propeller**, not a spare engine. No engine AD among the fixtures or in the Federal Register search is confirmable by model + serial alone with a repeating hours interval. See §7.

## 4. Example payloads and responses
Full real responses are in `mocks/<resolver>.json`, captured from the seeded dev site (see `mocks/README.md`). Requests used by the demo:

```ts
await call('seedDemo');                       // → { aircraft: 3, components: 7, rules: 2 }
await call('getFleet');                       // → AircraftSummary[] (N734AW ok, N218AW ok, N561AW grounded)
await call('previewInstall', { componentId: 'demo-prop-spare', aircraftId: 'demo-ac-n734aw', date: today, replaceComponentId: 'demo-prop-n734aw' });
// → InheritancePreview: AD 2010-04-05 (n) has 6.0 h left on the spare; aircraft goes ok → attention
await call('installComponent', { componentId: 'demo-prop-spare', aircraftId: 'demo-ac-n734aw', date: today, replaceComponentId: 'demo-prop-n734aw' });
await call('checkDispatch', { aircraftId: 'demo-ac-n734aw', plannedHours: 7, flightDate: today });
// → { allowed: false, reasons: [{ severity: 'block', message: 'Propeller 776120: AD 2010-04-05 (n) interval would be exceeded by 1.0 h on this flight.', … }, …], needsReviewCount: 0, checkedAt }
await call('checkDispatch', { aircraftId: 'demo-ac-n734aw', plannedHours: 5, flightDate: today });
// → allowed: true, warn "… 1.0 h left after this flight"
await call('checkDispatch', { aircraftId: 'demo-ac-n561aw', plannedHours: 1 });
// → allowed: false (records gap on prop 803377) + 3 warns "Needs review" (engine vs AD 2026-22-13 (h)(1), (h)(4), (h)(5)), needsReviewCount: 3
```

Errors: `{ ok: false, code: 'NOT_FOUND' | 'VALIDATION' | 'CONFLICT' | 'UNAVAILABLE' | 'INTERNAL', error: '<human message>' }`.

## 5. Polling and async notes
- `importAd` returns `{ adId, ruleId }` immediately with the rule `queued`. The `extract-queue` consumer moves it to `extracting`, then to `needs_review`, `approved` (only when `autoApproveVerified` is on and every field verified with no conditions) or `failed`. Poll `getRule({ id: ruleId })` every 2 s; stop on any status other than `queued`/`extracting`.
- Observed on the dev site (2026-12-20): 3.5–28 s per extraction (mean 13.8 s over 13 fixtures; AD 2013-21-02 about 10 s; AD 2009-10-09 about 40 s including one repair call). Poll for up to 2 minutes before showing "still working".
- When the model's answer is not valid JSON or does not match the schema, the pipeline makes **one** repair call that quotes the problem. Both cases happened live on AD 2009-10-09.
- **LLM quota:** Forge caps apps that are not paid Marketplace apps at **$1.00 of LLM usage per hour** per site. On a quota or rate-limit error the rule goes back to `queued`, with `error` saying when the next try is ("LLM usage limit reached; retrying in 15 minutes (attempt 2 of 8)"). Show that message instead of a spinner.
- `failed` (the LLM call itself failed) and `needs_review` with `rule: null` (output not JSON or not matching the schema; `error` says why): the person enters the rule by hand with `updateRule`. Every leaf they enter is `human`.
- Re-importing an AD that is already imported returns its existing rule. If that rule was rejected, a new extraction is queued.

## 6. Capability flags
`getCapabilities` → `{ llmAvailable, fedRegReachable, validatorInstalled, demoSeeded, complianceProjectKey }`. Hide "Import from Federal Register" when `fedRegReachable` is false; show paste-text import instead. Every core feature works with `llmAvailable: false`: rules can be entered by hand. `demoSeeded` → show "Reset demo" in settings.

## 7. Demo walkthrough data

**Demo AD: AD 2010-04-05 (FR 2010-3113)**, McCauley 1A103/TCM series propellers (fitted to Cessna 152). **Verified by the team on 2026-12-21** (`packages/engine/test/fixtures/targets/2010-3113.json` against `raw/2010-3113.txt`). Why this AD:
- applicability is model-only and **all serial numbers**, with no part-number or service-bulletin dependency, so the engine confirms it (`match: yes`) and the obligation is never `unknown`;
- repeat inspection **every 750 hours TIS** (paragraph (n)); initial = later of 1,500 h TSN or 50 h after the effective date;
- open simplification to confirm: the (g) branch (props previously inspected under ASB 221C/221D) is not modelled; record that inspection as a compliance record.

**Seed (`seedDemo`; dates are relative to the seed day T, UTC).** Registrations and serials are fictional.

| Aircraft | Engine (Lycoming O-235-L2C) | Propeller (McCauley 1A103/TCM6958) | State after seed |
|---|---|---|---|
| N734AW (Cessna 152) | L-23017-15, 1240.5 h | 781042, 3950 h; last (n) at 3610 h (T−120) → due 4360 h | ok |
| N218AW | L-24589-15, 2105.0 h | 792315, 5212 h; last (n) at 4650 h (T−200) → due 5400 h | ok |
| N561AW | L-26114-15, 860.2 h; **Needs review** for AD 2026-22-13 | 803377, 2480 h; **no compliance record** | **grounded** (records gap) |
| Spare (stores) | — | **776120**, 3826 h; last (n) at 3082 h (T−300) → due 3832 h → **6.0 h left** | — |

Baselines at T−30; 30 days of deterministic flights (0.5–2.5 h/day) per aircraft. Two approved rules: AD 2010-04-05 and AD 2026-22-13 (Lycoming crankshafts, kept for the Needs-review state; N734AW/N218AW engines are marked "not affected"). Rules come from the DRAFT targets, and the seed runs the quote verifier on them.

**AD review scene (video), live on the dev site:**
- **AD 2009-10-09** (FR E9-11029, Cessna 150 and 152 series airplanes) is in review with real results: **12 fields verified and 3 failed**.
  - Two actions say "100 hours TIS or 12 months, whichever first", but their quotes stop at "100 hours time-in-". The 12 months is in an AD table outside the quote, so the verifier fails them: *"12 months does not appear in the quote."*
  - One action has no quote; the model said the compliance time is not stated for that table row.
  - It matches no demo parts (the demo fleet has engine and propeller components only), so it doesn't change the fleet.
  - Fix a quote in the editor (that field becomes Human), then approve. Or approve with `overrideFailed`.
- **AD 2013-21-02** (FR 2013-25342, Lycoming TIO-540 and Continental TSIO-360 engines with certain Hartzell turbochargers): every field verified (10/10), with a conditions note. It shows the all-green review case and matches no demo parts.

**Walkthrough** (as first run from the dev console; the UI now does the same steps):
1. **Seed demo** → fleet: two green, N561AW red (records gap) plus 3 Needs-review obligations on its engine (one per AD 2026-22-13 action; `needsReviewCount` counts obligations, not ADs — group them by `ruleId` in the UI).
2. **Preview install** spare prop 776120 → N734AW, replacing 781042 → "AD 2010-04-05 (n): 6.0 h left"; N734AW goes ok → attention.
3. **Install** → N734AW now carries 776120; 781042 goes to stores.
4. **Check dispatch N734AW 7 h** → **blocked**: "Propeller 776120: AD 2010-04-05 (n) interval would be exceeded by 1.0 h on this flight." A 5 h flight is allowed with a "1.0 h left" warning.

Reset any time with **Reset demo** (deletes only `is_demo` rows), then **Seed demo** again.

## 8. Known issues and TODOs
- **EVAL (2026-12-20, `EVAL.md`):** 13/13 outputs were valid rules; 80% of scored fields match the **draft** targets; the verifier passed 160 of 165 fields; 4 of 13 rules have a failed field; mean 13.8 s per extraction. The run exposed two gaps, now closed in the verifier:
  - a serial filter that matches nothing (`allSerials: false` with no ranges or list), which would make an AD silently not apply;
  - wildcard models with no support in the quote.
  The quote verifier cannot see **omissions** (a value the rule should have and doesn't). Added after the run: the **coverage check** (`src/extract/coverage.ts`, see §3 and EVAL.md → Coverage check). On the 13 saved extractions it finds 0 warnings: they carry every scanned value, mostly through conditions notes (2020-21440 keeps its serial range in the note, so the range is covered). On the draft targets it finds 3, all on the demo AD (paragraphs not modelled as their own action). Mutation test on the targets: dropped actions 12/12, serial ranges 1/1, exact models 470/476 caught. Not scanned: dates, single serials, serial tables, propeller-style model names. Every extracted rule still goes to human review by default.
  Prompt ideas not yet applied (the eval matches the prompt as shipped): ask for the whole sentence as the effective-date quote; ask for `allSerials: true` plus `suffixIn` for suffix-only filters; ask for exact model lists. Re-run `npm run eval start|collect|report` after changing the prompt; it costs about 120k input and 32k output tokens.
- **Eval web trigger: removed** at the `backend-handoff` tag. It let `scripts/eval.ts start|collect` and `scripts/capture-mocks.ts` drive the real pipeline on the dev site (token-guarded). `eval.ts report` still works offline. To use it again, restore `src/eval/trigger.ts` and its manifest entries from commit `b1b3903`, deploy to development only, set the encrypted `EVAL_TOKEN` variable, and remove it again afterwards. Leftover `eval:*` rows in the dev site's `settings` table are public Federal Register text and harmless.
- **Federal Register User-Agent:** the Federal Register answers HTTP 429 to full-text requests without a descriptive User-Agent. Every request goes through `src/fedreg/forgeFetch.ts`, which names the app and sends no site or user details.
- **Fresh AD for the video: done.** AD 2009-10-09 (12 verified, 3 failed) and AD 2013-21-02 (all verified), see §7.
- **Forge LLM response shape:** `choices[0].message.content` came back as an **array** of `{ type: 'text', text }` parts, not a string. The LLM client must accept both.
- **Custom UI build gotchas (fixed):** each UI needs its own `tsconfig.json` with `"jsx": "react-jsx"`. Without it, the root tsconfig gives the classic JSX runtime and the page fails with "React is not defined". Vite builds a single bundle with no `crossorigin` attribute (see `static/*/vite.config.ts`). Frontend agent: keep both.
- Target rules in `test/fixtures/targets/` need team verification. **Fixture tests run only for targets with `verifiedBy` set**; today 2010-3113 runs and the other 12 are skipped. To verify one, check it against `raw/<doc>.txt`, set `"verifiedBy": "<name>"`, and optionally add `"cases": [{ "component": {kind, make, model, serial}, "expected": "yes"|"no"|"unknown" }]`.
- If a component is created on the same day as its first install with flights logged that day, those flights count once in `totalHours` (the baseline). The resolver should create the install event with the same hours.
- **Federal Register search filtering** (`src/fedreg/filter.ts`, per team request). `conditions[term]` is noisy (on the dev site, 2 of the 3 Hartzell results weren't ADs). The client drops:
  - titles that don't start with "Airworthiness Directives" (`not_ad`),
  - `type: "Proposed Rule"`, NPRM or SNPRM actions (`proposed_rule`),
  - `type: "Correction"`, a `correction_of` value, actions like "Final rule; correction." or "correcting amendment", and titles ending "; Correction" (`correction`),
  - "withdrawal", "rescission" and "removal" actions (`withdrawal`),
  - any other non-`Rule` type.
  "Final rule; request for comments." **is kept**, because it's an AD adopted immediately.
- Older ADs (pre-2010) put the heading before the paragraph letter ("Applicability\n(c) …"). The section splitter must handle both orders.

## 8a. Fixture set review (2026-12-20)
I checked every fixture's title and applicability for transport-category terms. **None found.**

| Make | Fixtures | Kind |
|---|---|---|
| Lycoming | 2024-25365, 2026-04281, 2026-17584, 2026-22785 | piston engines |
| Continental | 2023-02152, 2023-03796, 2023-05339, 2023-20445 | piston engines |
| Hartzell | E8-14312, E9-25290, 2013-17664 | GA propellers |
| McCauley | 2020-21440 (governors), **2010-3113 (demo AD, propellers)** | propellers |

Engines and propellers only (airframe candidates dropped per team decision). The team picks the final fixture set.

## 9. Validator setup steps

For the README and the Setup screen copy. The validator is a Forge **preview** module.

1. **Choose a compliance project** (Airworthy → Settings → Compliance project). Compliance tasks are created there. The app must be able to create issues in it: in company-managed projects apps get this through the *atlassian-addons-project-access* role by default.
2. **Open the booking workflow:** Jira settings → Work items → Workflows (company-managed), or Project settings → Workflow (team-managed). Use the **new workflow editor**: Forge function validators can only be added and edited there.
3. **Select the dispatch transition** (e.g. "Scheduled → Dispatched"), open **Rules → Add rule → Validate details**, and choose **"Airworthy — aircraft must be airworthy"**. Save and publish the workflow.
4. **Label bookings:** `aw-aircraft-<REG>` (e.g. `aw-aircraft-N734AW`) and `aw-hours-<N>` (e.g. `aw-hours-6.5`). Labels changed on the transition screen are used; otherwise the issue's stored labels.
5. **Try it:** with the demo seeded and the swap done, transition a booking labelled `aw-aircraft-N734AW` `aw-hours-7` → blocked with the reason; `aw-hours-5` → allowed.

Behaviour:
- Several **different** `aw-aircraft-` labels → **blocked**: "Airworthy: Booking has several aircraft labels (N734AW, N561AW): keep one." Several different `aw-hours-` labels → blocked the same way ("…several planned-hours labels (5 h, 7 h)…"), even without an aircraft label. Airworthy never picks one. (Before this fix it silently used the first label: AWD-7 was checked against N561AW.) The same value twice in different case (`aw-aircraft-n734aw`) or form (`aw-hours-7.0`) is fine.
- No `aw-aircraft-` label, or an aircraft that is not in Airworthy → **allowed** (unrelated issues in the same workflow never break).
- Labelled and not airworthy → **blocked**, with the first one or two reasons ("+N more in Airworthy").
- Labelled but Airworthy cannot check (cannot read the issue, database unavailable) → **blocked** with "could not check … Try again". An admin put the validator on this workflow on purpose, so an unchecked flight does not go through silently. If the app cannot read issues in the project, every labelled booking is blocked with that message.
- No `aw-hours-` label → checked for 0 planned hours: only overdue items (and records gaps) block.
- The manifest enables company-managed **and** team-managed projects (`projectTypes`).


## 10. Files the frontend agent owns
`static/app/src/**`, `static/panel/src/**`, and their `package.json` / `vite.config.ts` / `index.html`. Do not edit `src/`, `packages/`, `shared/` or `manifest.yml`, apart from resource paths and UI module titles, without noting it here.

## 11. Backend → frontend (answers and requests, 2026-12-20)

**Answers to "Frontend requests"**
- Dispatch fields: done. Both `checkDispatch` and `dispatchForIssue` return `maxDispatchHours` / `blockedAtAnyHours`, and the mocks are recaptured.
- Validator steps: §9. `validatorInstalled: true` now means the validator **enforces** (it is no longer a no-op). Forge cannot tell the app whether an admin has added it to a workflow, so there is no "attached" flag. Say "Add it to your booking workflow (see steps)" rather than claiming it is active.
- Earliest forecast in `getFleet`: not done (M5 if needed). N218AW details: `getAircraft` with `demo-ac-n218aw` works live, but is not in the mocks. `dispatchForIssue` needs a user context, so it cannot be captured by script. Its shape is the `checkDispatch` verdict plus `aircraftRegistration` and `plannedHours`.
- Manual rule with the LLM off: `importAd({ pastedText })` stores the AD and queues extraction, which ends `failed` with `error` set. Then `updateRule({ id: ruleId, rule })` saves the first rule: every leaf becomes `human`, the status becomes `needs_review`, and `approveRule` works as usual. So yes, `updateRule` can create the first rule after a failed extraction.

**Requests (new in M3/M4; all fields are additive)**
1. **Coverage warnings on the review screen** (`RuleDetail.coverageWarnings`). Show them under the field verification, as warnings rather than failures:
   - **Unacknowledged:** amber "Possible omission" with `reason`, `paragraph` and `context`. Highlight `span` in the AD text, the same way as `quoteSpan`. Offer **Acknowledge…**: a note box that calls `acknowledgeCoverage({ id, keys: [key], note })`. Approval stays allowed with unacknowledged warnings; no override is needed.
   - **Acknowledged:** collapsed or muted, with "Acknowledged: <note>", "by <user> on <date>" (`by: null` → "demo seed"), and **Withdraw** (`note: null`). The demo AD 2010-04-05 shows its 3 this way: one note covering (f)(1), (g)(1) and (g)(2).
   - Rule list: badge with `coverageWarningCount` (unacknowledged only) next to failed fields.
2. **Settings → Compliance tasks:** a "Create Jira tasks now" button that calls `syncComplianceTasks`. Show `created` issue keys as links, `alreadyTracked`, `failed[].error`, and `skippedReason` when set. If `remaining > 0`, say "the rest are being created in the background".
3. **Setup:** show `getCapabilities().lastDailyRun` ("Last daily check: <at>, <imported.length> new ADs, <tasks.created.length> tasks"; list `errors`).
4. **Booking issue panel:** no change. The validator uses the same labels.
5. **Done (your request):** `getCapabilities().complianceTaskKeys` returns every existing task key, keyed by obligation id.
6. **Issue panel, conflicting labels:** `dispatchForIssue` now returns `allowed: false`, `blockedAtAnyHours: true`, `aircraftRegistration: null`, `plannedHours: null` and one `block` reason ("Booking has several aircraft labels (N734AW, N561AW): keep one."). Handled in `08ee88f` with a red blocked verdict even with no registration.


## Frontend status

Frontend final: ee8cf9b

**Production capture status** — [Airworthy production](https://one-atlas-e4o9r.atlassian.net/jira/apps/200c4c35-0374-4fe8-b96b-f6c44d693afb/69b1bdb3-7941-40eb-889a-9c1ed37e8cee) has its own data, separate from development. Five live v2.0.0 captures are in `screenshots/devpost/` and `screenshots/devpost.zip`. The extra empty Fleet capture is outside the ZIP. Setup shows the deployed guide before the README alignment. The AWD-only Dispatch transition has one existing validator previously tested in development. Jira offers two identically named Airworthy rules. Leave the dev site workflows unchanged. The team will capture the Jira refusal on the fresh site.

**Final production deploy request** — Backend, please run `npm run build:ui` with the final frontend through `ee8cf9b`, deploy to production and confirm the version. No development workflow changes requested.

### Frontend commits

- 2026-12-20 · `Frontend: confirm final UI and request production deploy` — Final UI ee8cf9b includes the conflicting-label verdict (08ee88f), part capitalisation (d64d14c) and README validator steps (23e22da). Rebuilt both bundles and verified all three in local Chrome with test data. No Jira changes or deployment.
- 2026-12-20 · `b77e42f` · `b77e42f` · `Frontend: record five live production Devpost captures` — Seeded production and captured Fleet, the 776120 inheritance preview, blocked 7 h dispatch on N734AW (6.0 h limit), AD 2010-04-05 with three acknowledged warnings and Setup. Confirmed the demo swap and left the project unset. Verified all five 2840 × 1654 PNGs and the local ZIP. No deployment or workflow changes.
- 2026-12-20 · `e54201a` · `Frontend: finalise the frontend commit log and backend deployment request` — Final pass 7. The implementation commits and live capture checkpoint are listed below. Backend owns the next deployment. No frontend deploy was run.
- 2026-12-20 · `252e1eb` · `Frontend: record production installation and live first-run capture` — Final pass 6 (partial). Installed production v2.0.0 on one-atlas-e4o9r.atlassian.net and verified the production environment URL in authenticated Chrome. Saved the live empty Fleet as screenshots/devpost/fleet-first-run.png. The screenshots directory is gitignored. Seeded Fleet, preview, blocked dispatch, production Jira transition refusal, AD Review and Setup still require live interaction. No mocks in that folder.
- 2026-12-20 · `ee8cf9b` · `Frontend: stabilise demo layouts while Jira data loads` — Final pass 5. Production bundles tested locally with delayed captured responses at 1280 × 910. Fleet, preview, blocked and cleared dispatch, issue panel and review with an omission had zero unexpected layout shifts, horizontal text overflow or console errors in light and dark Chrome runs. Both UI type checks and builds, 261 repository tests and four dispatch display tests passed.
- 2026-12-20 · `fc19f65` · `Frontend: clarify fresh site setup and verify empty views` — Final pass 4. Empty-state browser checks passed for Fleet, both add forms, Components, ADs and Setup with no project or available spaces. Verified the six README steps verbatim with AWD selected, plus aircraft labels. All seven fresh-site tests passed.
- 2026-12-20 · `23e22da` · `Frontend: align validator setup with the README workflow path` — Final pass 3. The six workflow steps use README §3 wording with the saved project key in place of the example AWD, falling back to “your space”. App build and type check passed.
- 2026-12-20 · `d64d14c` · `Frontend: capitalise part kinds across the app and panel` — Final pass 2. Shared display names cover detail pages, cards, the panel, installation and rule forms. Payload values stay lowercase. Both UI builds and type checks passed.
- 2026-12-20 · `08ee88f` · `Frontend: show conflicting booking labels as blocked` — Final pass 1. A denied verdict now takes priority over missing labels. Chrome verified the red blocked message, unlinked help and collapsed linked form. Panel type check and build passed.
- 2026-12-20 · `4c9cd7c` · `Frontend: record light and dark review and request development deployment` — Both UI builds and type checks, 243 repository tests and four dispatch display tests passed. Chrome exercised the production bundles in both themes with captured M4 responses and a simulated Forge bridge. Checked the review count, propeller preview, 7 h block and 5 h clearance (both with a 6.0 h limit), linked and unlinked bookings, applicability submission, omission highlighting, acknowledgement and withdrawal, AWD save payload, validator states and task sync. Manual sync returned 0 created and 4 already tracked in the capture. Simulated new-task and lookup responses verified Jira navigation. No live writes or frontend deployment. Screenshots are in the ignored local `screenshots/final/` directory and `screenshots/airworthy-final.zip`.
- 2026-12-20 · `c95f003` · `Frontend: sync compliance tasks and link returned Jira keys` — Setup honors saved project settings and validator capability, includes the workflow steps, task sync report and daily check. The global page and panel link known issue keys using Forge navigation. Both builds and UI type checks passed.
- 2026-12-20 · `9ad59f1` · `Frontend: review coverage omissions and correct the fleet review count` — Singular and plural tile labels, duplicate count removed, separate coverage warnings with source highlighting and acknowledge/withdraw controls. Both UIs built and app type check passed.
- 2026-12-20 · `ff0f7ec` · `Frontend: show dispatch limits for blocks and margin warnings` — Shared verdict display for the global page and issue panel. An explicit `blockedAtAnyHours: true` takes priority. Otherwise only blocks and clearances with a numeric warning margin show a numeric limit. A null limit means no hour limit under the incoming contract, superseding the earlier §3 convention. Please deploy this commit together with the updated backend. Both UI builds and type checks, 128 repository tests and four display tests passed. Run the latter with `node --test static/app/src/dispatch.test.mjs`.
- 2026-12-20 · `0473a1e` · `Frontend: replace the dev console with Airworthy workflows and issue panel` — Global page, issue panel, shared controls, source highlighting and both review passes. Both UI builds, type checks and local Chrome checks passed.

2026-12-20 · The global page and issue panel replace the Dev Console. Fleet, aircraft, movement preview, dispatch, component records, applicability, AD search and review, and Setup use the typed client. Demo loading is on empty Fleet and in Setup. Reset lives in Setup. Use aw-aircraft-N734AW and aw-hours-6.5 as booking labels. The dispatch checklist step tracks the current session.

- Production uses live calls. For a local sample preview run `VITE_MOCKS=1 npm run dev -w static/app`. Captures are individual snapshots, so writes do not persist across requests. Some aircraft, components and rules lack detail captures. The sample fleet forecast uses only captured summary obligations. Live mode requests all aircraft details.
- Kept single bundles per §8. Vite uses its built-in TSX transform because the installed React refresh wrapper failed with "Missing field moduleType" during development.
- Passed both UI TypeScript checks, both builds, 122 repository tests and Forge lint. Local Chrome smoke tests used captured responses and a simulated Forge bridge. Covered empty Fleet, swap preview, install response, 7 h block and 5 h clearance, source highlighting, Components, Setup, labelled and unlabelled panel states. Checked light and dark fallback styling and initial keyboard focus locally. Authenticated Jira theme, keyboard and live workflow checks remain open.
- Import a pasted AD before saving manual rule edits. The editor supports structured deadlines and intervals, with JSON for serial limits and exclusions. Workflow attachment is an admin step (§9).

## Frontend requests

- Please include the earliest forecast in getFleet to avoid one additional getAircraft call per aircraft. Include N218AW details and dispatchForIssue examples in the next mock capture.

### Development deployment

Forge deployed version 2.6.0 to development on 2026-12-20. The deployment succeeded. Forge eligibility reports "App is egressing data" for Runs on Atlassian. The manifest permits backend access to www.federalregister.gov. The UI adds no external fetches.

### Live review follow-up

The local builds include corrected aw-aircraft-N734AW and aw-hours-6.5 examples, calendar formatting, records-gap headlines, unique AD review counts, component filters and explanations, and capability-based validator copy. Setup always offers Load demo fleet. The AD queue is above the import forms. Local Chrome checks confirmed both approved ADs in the captured listRules response, including 2010-04-05. Live Jira state remains unverified. Screenshots in screenshots/ use saved resolver responses and a simulated Forge bridge. The follow-up deployment was blocked by automatic approval review, so these changes are local only.

### Second frontend review

Both production bundles use shared/client.ts. USE_MOCKS requires both Vite development mode and VITE_MOCKS=1. The earlier dark screenshot used a stale captured response injected by a local test bridge. Updated screenshots use the current local demo engine for fleet obligations and captured scenarios for other views, with simulated Jira context. No authenticated Jira checks or deployment in this pass.

The review tile counts distinct ADs across affected aircraft, including grounded aircraft. Card decisions apply to the selected action. Linked bookings collapse manual checks and can open the affected component’s compliance form. Dispatch shows excess hours and consumes maxDispatchHours when available. AD text cleanup maintains an index back to the original text for highlights and selections. Verified all eight captured demo source spans, both UI builds and type checks, 122 repository tests and Chrome flows including both decision choices and panel recording through the simulated bridge.
