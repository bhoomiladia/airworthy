# BACKEND.md — Airworthy (Codegeist 2026) · Agent 1 of 2

> **You are the BACKEND agent.** You build everything except the real user interface: the rule engine, data layer, Forge backend, AD ingestion/extraction, Jira integration, demo seed, tests, and the **typed contract** the frontend will use.
> A **different coding agent** will build the frontend later, in this same repository, using `FRONTEND.md`. It will rely only on what you leave behind: `shared/contract.ts`, the working resolvers, and `HANDOFF.md`. Build for that handoff from minute one.
> When this file and the **official Forge docs** disagree on syntax, follow the docs and record the change in `HANDOFF.md`.

---

## 0. Hard constraints

| Constraint | Value |
|---|---|
| Submission deadline | **23 Dec 2026, 01:30 IST** (22 Dec 12:00 PM PT). Team target **00:30 IST**. |
| **Backend handoff deadline** | **Mon 22 Dec, 14:00 IST** — resolvers working on the dev site + `HANDOFF.md` complete, so the frontend agent has time. Ship a usable subset earlier if possible. |
| Platform | Atlassian Forge, Jira Cloud. Must install in a judge's site via a Forge **installation link**. |
| Category | Apps for Specialized Industries |
| Judging (equal weight) | Technological Implementation, Design, Potential Impact, Innovation/Idea, Presentation. Ties broken in that order. |

**Judging rule that shapes the backend:** Technological Implementation penalises *"a shallow wrapper or a single hardcoded demo path."* Judges will install and test the app themselves. Every flow must work on **judge-entered data**, not only on seeded data.

**Rovo is paid-only** and may be missing on a judge's site. **No core feature may depend on Rovo.**

---

## 1. Product in one paragraph

Airworthy tracks FAA **Airworthiness Directive (AD)** obligations at the level of **serialized parts** (engines, propellers, appliances), not aircraft. An aircraft's airworthiness is **derived at query time** from the parts currently installed (per an install/remove event log) plus each part's own compliance history. When a part moves between aircraft, its obligations move with it. Before an install, Airworthy previews what the part brings. A dispatch check (in-app, plus a Jira workflow validator) refuses to dispatch an aircraft with overdue or about-to-expire obligations. AD text comes from the public **Federal Register API** (or is pasted in). An LLM translates AD text into a **typed rule DSL** with a verbatim quote for every field. A **quote verifier** rejects ungrounded fields. A **pure, unit-tested engine** computes every deadline.

**The LLM never computes a deadline or a verdict. Code does.**

---

## 2. Your scope

### 2.1 You build (in this order)
1. **Rule DSL + engine** (`packages/engine`, pure TypeScript) with a Vitest suite.
2. **`shared/contract.ts`**: the typed resolver contract (§7). Write it early, then implement it.
3. **Data layer** (Forge SQL migrations + repository).
4. **Resolvers** implementing the full contract.
5. **AD ingestion** from the Federal Register, plus pasted text.
6. **Extraction pipeline**: section splitter, Forge LLM, zod parsing, quote verifier, review statuses, async queue.
7. **Jira integration**: compliance tasks, the workflow validator, label conventions.
8. **Scheduled daily job**: ingest new ADs for fleet makes and recompute statuses.
9. **Demo seed / reset.**
10. **Placeholder UI** (§8): a minimal "Dev Console" global page and issue panel, so the app deploys and you can test every resolver. The frontend agent will replace these.
11. **`scripts/eval.ts`**, which writes `EVAL.md` (extraction accuracy).
12. **`HANDOFF.md`** (§10).

### 2.2 You do NOT build
The real UI, styling, design system work or UX copy beyond engine reason strings. Leave all of that to the frontend agent. Don't touch `static/app/src/` beyond the placeholder.

### 2.3 Out of scope for the whole project
Full logbooks, general inspections as tracked items, parts inventory/purchasing, EASA/other regulators, Teamwork Graph, any certification claim.

### 2.4 Stretch (only after §11 is complete)
- `rovo:mcp` tool `check_airworthiness` + `rovo:agent` (reuse `checkDispatch`).
- Supersedence detection (a new AD supersedes an older one).

---

## 3. Tech stack

- Forge, Node.js 22 runtime. Packages: `@forge/api`, `@forge/resolver`, `@forge/sql`, `@forge/llm`, `@forge/events`.
- TypeScript `strict: true`, `zod`, `date-fns`, Vitest, ESLint + Prettier.
- npm workspaces: `packages/engine`, `shared`, root app.

Use the **Forge MCP server** (developer.atlassian.com/platform/forge/forge-mcp/) if it's available in this session to verify every manifest key and API marked **VERIFY**. Never guess Forge syntax; write a 10-line spike instead.

```bash
npm install -g @forge/cli
forge login
forge create        # Custom UI global page template, name: airworthy
forge deploy && forge install   # Jira, dev site
forge tunnel
```

---

## 4. Repository layout (you create all of it; the frontend agent owns `static/*/src` later)

```
airworthy/
├─ BACKEND.md · FRONTEND.md · HANDOFF.md · README.md · EVAL.md
├─ manifest.yml
├─ package.json                  # workspaces
├─ shared/
│  └─ contract.ts                # THE CONTRACT — resolver names, payloads, DTOs
├─ packages/engine/              # PURE TS. No @forge imports, no network, no clock.
│  ├─ src/ dsl.ts serial.ts applicability.ts hours.ts obligations.ts
│  │       forecast.ts status.ts inheritance.ts dispatch.ts index.ts
│  └─ test/ fixtures/ *.test.ts
├─ src/                          # Forge backend
│  ├─ index.ts                   # exports resolver, validator, daily, extractConsumer
│  ├─ resolvers/                 # one file per contract area
│  ├─ db/ migrations.ts repo.ts
│  ├─ fedreg/client.ts
│  ├─ extract/ sections.ts prompt.ts llm.ts verify.ts
│  ├─ jira/ tasks.ts validator.ts labels.ts
│  ├─ triggers/ daily.ts extractConsumer.ts
│  └─ demo/seed.ts
├─ static/
│  ├─ app/                       # PLACEHOLDER Dev Console (frontend agent replaces src/)
│  └─ panel/                     # PLACEHOLDER issue panel (frontend agent replaces src/)
└─ scripts/eval.ts
```

---

## 5. manifest.yml (draft — **VERIFY every key**)

```yaml
modules:
  jira:globalPage:
    - key: airworthy-global
      resource: main
      resolver: { function: resolver }
      title: Airworthy
  jira:issuePanel:
    - key: airworthy-dispatch-panel
      resource: panel
      resolver: { function: resolver }
      title: Airworthy dispatch check
  jira:workflowValidator:
    - key: airworthy-dispatch-validator
      name: Airworthy — aircraft must be airworthy
      description: Blocks the transition if the linked aircraft has overdue or expiring AD obligations.
      function: validator            # VERIFY function-based validator contract
  scheduledTrigger:
    - key: airworthy-daily
      function: daily
      interval: day
  consumer:
    - key: extract-consumer
      queue: extract-queue
      resolver: { function: extractConsumer, method: extract }   # VERIFY
  sql:
    - key: main
      engine: mysql                  # VERIFY
  llm:
    - key: airworthy-llm
      model: [claude]                # VERIFY
  function:
    - { key: resolver, handler: index.resolver }
    - { key: validator, handler: index.validator }
    - { key: daily, handler: index.daily }
    - { key: extractConsumer, handler: index.extractConsumer }
resources:
  - { key: main, path: static/app/dist }
  - { key: panel, path: static/panel/dist }
permissions:
  scopes: [read:jira-work, write:jira-work, read:jira-user]
  external:
    fetch:
      backend: [www.federalregister.gov]
app:
  runtime: { name: nodejs22.x }
```

- **Only egress:** `www.federalregister.gov`. No customer data leaves Atlassian.
- The validator only works on **company-managed** projects.
- If a module is unavailable on a site, degrade gracefully. Report it through `getCapabilities()` (§7) instead of crashing.

---

## 6. Data model, DSL and engine

### 6.1 Forge SQL schema

```sql
CREATE TABLE aircraft (
  id VARCHAR(36) PRIMARY KEY, registration VARCHAR(16) NOT NULL UNIQUE,
  make VARCHAR(64), model VARCHAR(64), serial VARCHAR(64), created_at DATETIME);

CREATE TABLE component (
  id VARCHAR(36) PRIMARY KEY,
  kind ENUM('airframe','engine','propeller','appliance') NOT NULL,
  make VARCHAR(64) NOT NULL, model VARCHAR(64) NOT NULL, serial VARCHAR(64) NOT NULL,
  hours_at_baseline DECIMAL(10,1) NOT NULL DEFAULT 0, baseline_date DATE NOT NULL,
  UNIQUE KEY (make, model, serial));

CREATE TABLE install_event (       -- event-sourced; current config = latest event per component
  id VARCHAR(36) PRIMARY KEY, component_id VARCHAR(36) NOT NULL,
  aircraft_id VARCHAR(36), type ENUM('install','remove') NOT NULL,
  at_date DATE NOT NULL, component_hours DECIMAL(10,1) NOT NULL, note VARCHAR(255));

CREATE TABLE flight_log (
  id VARCHAR(36) PRIMARY KEY, aircraft_id VARCHAR(36) NOT NULL,
  flight_date DATE NOT NULL, hours DECIMAL(5,1) NOT NULL);

CREATE TABLE ad_document (
  id VARCHAR(36) PRIMARY KEY, fr_document_number VARCHAR(32) UNIQUE,
  ad_number VARCHAR(32), title VARCHAR(512), effective_date DATE,
  source ENUM('fedreg','paste') NOT NULL, raw_text MEDIUMTEXT NOT NULL, fetched_at DATETIME);

CREATE TABLE ad_rule (
  id VARCHAR(36) PRIMARY KEY, ad_id VARCHAR(36) NOT NULL,
  status ENUM('queued','extracting','needs_review','approved','rejected','failed') NOT NULL,
  rule_json JSON, verification_json JSON, error VARCHAR(512),
  approved_by VARCHAR(128), approved_at DATETIME, updated_at DATETIME);

CREATE TABLE compliance_record (
  id VARCHAR(36) PRIMARY KEY, component_id VARCHAR(36) NOT NULL,
  rule_id VARCHAR(36) NOT NULL, action_id VARCHAR(64) NOT NULL,
  complied_date DATE NOT NULL, component_hours DECIMAL(10,1) NOT NULL,
  aircraft_id VARCHAR(36), method VARCHAR(255), jira_issue_key VARCHAR(32));

CREATE TABLE compliance_task (     -- idempotency for Jira task creation
  component_id VARCHAR(36), rule_id VARCHAR(36), action_id VARCHAR(64),
  jira_issue_key VARCHAR(32), PRIMARY KEY (component_id, rule_id, action_id));

CREATE TABLE settings (k VARCHAR(64) PRIMARY KEY, v JSON);
```

Never store personal data beyond Atlassian accountIds.

### 6.2 Rule DSL (`packages/engine/src/dsl.ts`) — the core IP

```ts
export type Grounded<T> = { value: T; quote: string | null; source: 'llm' | 'human' };
export type SerialRange = { from: string; to: string };                 // inclusive
export type ComponentKind = 'airframe' | 'engine' | 'propeller' | 'appliance';

export type Applicability = {
  componentKind: ComponentKind;
  make: Grounded<string>;                 // normalized uppercase
  models: Grounded<string[]>;             // "*" = all models of the make
  serials?: Grounded<{ ranges: SerialRange[]; list: string[]; allSerials: boolean }>;
  excludes?: Grounded<{ ranges: SerialRange[]; list: string[] }>;
  conditionsNote?: Grounded<string>;      // anything non-machine → forces review
};

export type Threshold =
  | { kind: 'hoursAfterEffective'; hours: number }
  | { kind: 'monthsAfterEffective'; months: number }
  | { kind: 'daysAfterEffective'; days: number }
  | { kind: 'componentTotalHours'; hours: number }
  | { kind: 'calendarDate'; date: string }
  | { kind: 'nextAnnual' };               // = effective + 12 months (setting), always flagged for review

export type Repeat = { hours?: number; months?: number; logic: 'first' | 'later' };

export type Action = {
  id: string;                             // e.g. "g1"
  description: Grounded<string>;
  initial: Grounded<{ thresholds: Threshold[]; logic: 'first' | 'later' }>;
  repeat?: Grounded<Repeat>;
  terminatingActionNote?: Grounded<string>;
};

export type Rule = {
  adNumber: Grounded<string>;
  effectiveDate: Grounded<string>;        // ISO date
  applicability: Applicability[];
  actions: Action[];
};
```
Mirror every type with a zod schema. Freeze the DSL after milestone M1; anything it can't represent goes into `conditionsNote` and human review.

### 6.3 Engine rules
All functions are pure. `asOf: Date` is always passed in; there is never a `new Date()` inside the engine.

- **serial.ts:** normalize (uppercase, strip spaces/dashes for comparison). Parse with `/^([A-Z]*)(\d+)([A-Z]*)$/`. A range matches when prefix and suffix are equal and the number is within bounds. If either side won't parse, return `'unknown'`, never `false`.
- **applicability.ts:** `matches(rule, component): 'yes'|'no'|'unknown'`, checking kind, make, models (with an alias table, e.g. drop a leading "Model "), serial ranges and excludes.
- **hours.ts:** a component's total hours at date D = `hours_at_baseline` + flight-log hours of each aircraft it was installed on, **for the intervals it was installed** (taken from install events). This is what makes "obligations follow the part" real.
- **obligations.ts:** for each (component, rule, action), take the latest compliance record. With none, resolve the initial thresholds against the effective date and the component's hours at that date, then combine them with `logic` (first = min, later = max). If complied and the action repeats, the next due is last compliance + the repeat interval. If complied and it doesn't repeat, the status is `complied`.
- **forecast.ts:** utilization = mean daily hours over the aircraft's last 30 days. With no flight logs, fall back to 0.5 h/day and set `utilizationIsFallback: true`.
- **status.ts:** worst-of rollups. Overdue → `grounded`. ≤ 10 h or ≤ 14 days remaining (configurable) → `attention`. Unknown or unreviewed → `unknown`. Otherwise `ok`.
- **inheritance.ts:** `previewInstall(component, targetAircraft, asOf)` returns the obligations the part brings, evaluated at the **target** aircraft's utilization, any **records gaps** (an applicable recurring AD with no compliance record), and the target's status before and after.
- **dispatch.ts:** `checkDispatch(aircraft, plannedHours, flightDate, asOf)` blocks if any installed component's obligation is overdue, or would be exceeded by `plannedHours` on that date. Reasons are human-readable and appear verbatim in Jira, e.g. `"Engine L-48213-51A: AD 2026-xx-yy (g)(1) interval would be exceeded by 1.2 h on this flight."`

### 6.4 Required tests (Vitest, engine coverage ≥ 90%)
1. Serial range bounds, prefix mismatch, unparseable → unknown.
2. "Whichever occurs first" (100 h or 12 months).
3. "Whichever occurs later".
4. Repeating interval after compliance.
5. One-time AD complied → complied.
6. **Engine swap:** 40 h on aircraft A, moved to B, flies 55 h → 95 h accrued; the obligation follows to B and A goes green.
7. The inheritance preview changes the target aircraft's status.
8. Dispatch blocked because planned hours exceed what remains.
9. `asOf` determinism.
10. Fixture tests for each hand-verified real AD in `test/fixtures/`.

---

## 7. THE CONTRACT — `shared/contract.ts`

Write this file first and keep it accurate; it's the only interface the frontend agent will trust. All resolvers return `Result<T>`. You may **add** fields or resolvers. If you must **change or remove** something, record it under "Contract deviations" in `HANDOFF.md`.

```ts
// shared/contract.ts
import type { Rule, ComponentKind, Grounded } from '../packages/engine/src/dsl';
export type { Rule, ComponentKind, Grounded };

export type Result<T> = { ok: true; data: T } | { ok: false; error: string; code?: ErrorCode };
export type ErrorCode = 'NOT_FOUND' | 'VALIDATION' | 'CONFLICT' | 'UNAVAILABLE' | 'INTERNAL';

export type Status = 'ok' | 'attention' | 'grounded' | 'unknown';
export type ObligationStatus = 'ok' | 'due_soon' | 'overdue' | 'complied' | 'unknown';
export type RuleStatus = 'queued' | 'extracting' | 'needs_review' | 'approved' | 'rejected' | 'failed';

export interface Capabilities {
  llmAvailable: boolean; fedRegReachable: boolean; validatorInstalled: boolean;
  demoSeeded: boolean; complianceProjectKey: string | null;
}

export interface Obligation {
  id: string;                       // `${componentId}:${ruleId}:${actionId}`
  componentId: string; componentLabel: string;   // e.g. "Engine L-48213-51A"
  ruleId: string; adNumber: string; actionId: string; actionDescription: string;
  status: ObligationStatus;
  remainingHours: number | null; remainingDays: number | null;
  dueHours: number | null; dueDate: string | null; forecastDate: string | null;
  lastCompliance: { date: string; componentHours: number; aircraftRegistration: string | null } | null;
  recurring: boolean; intervalHours: number | null; intervalMonths: number | null;
  sourceQuote: string | null;       // the quote that grounds the requirement
  reason: string;                   // engine-produced plain-language summary
}

export interface AircraftSummary {
  id: string; registration: string; make: string | null; model: string | null;
  status: Status; worstObligation: Obligation | null;
  openObligations: number; installedComponents: number;
  utilizationHoursPerDay: number; utilizationIsFallback: boolean;
}

export interface InstalledComponent {
  id: string; kind: ComponentKind; make: string; model: string; serial: string;
  totalHours: number; status: Status; installedSince: string;
}

export interface InstallEventDTO {
  id: string; componentId: string; componentLabel: string;
  aircraftId: string | null; aircraftRegistration: string | null;
  type: 'install' | 'remove'; date: string; componentHours: number; note: string | null;
}

export interface AircraftDetail extends AircraftSummary {
  serial: string | null;
  components: InstalledComponent[];
  obligations: Obligation[];
  history: InstallEventDTO[];
  recentFlights: { date: string; hours: number }[];
}

export interface ComponentSummary {
  id: string; kind: ComponentKind; make: string; model: string; serial: string;
  location: { aircraftId: string; registration: string } | 'spare';
  totalHours: number; status: Status; openObligations: number;
}

export interface ComplianceRecordDTO {
  id: string; ruleId: string; adNumber: string; actionId: string;
  date: string; componentHours: number; aircraftRegistration: string | null;
  method: string | null; jiraIssueKey: string | null;
}

export interface ComponentDetail extends ComponentSummary {
  movements: InstallEventDTO[]; compliance: ComplianceRecordDTO[]; obligations: Obligation[];
}

export interface InheritancePreview {
  component: ComponentSummary;
  from: { aircraftId: string; registration: string } | 'spare';
  target: { aircraftId: string; registration: string };
  broughtObligations: Obligation[];     // evaluated at target utilization
  recordsGaps: { ruleId: string; adNumber: string; actionId: string; message: string }[];
  statusBefore: Status; statusAfter: Status;
  summary: string;                      // engine sentence, e.g. "This engine brings 2 recurring ADs…"
}

export interface DispatchReason {
  severity: 'block' | 'warn'; message: string;
  obligationId: string | null; componentId: string | null; ruleId: string | null;
  marginHoursAfterFlight: number | null;
}
export interface DispatchVerdict { allowed: boolean; reasons: DispatchReason[]; checkedAt: string; }

export interface FedRegResult {
  frDocumentNumber: string; title: string; adNumber: string | null;
  publicationDate: string; effectiveDate: string | null; alreadyImported: boolean;
}

export interface FieldVerification {
  path: string;                         // JSON path into Rule, e.g. "actions[0].repeat"
  state: 'verified' | 'failed' | 'human';
  quote: string | null;
  quoteSpan: { start: number; end: number } | null;   // char offsets in adText, for highlighting
  reason: string | null;                // why it failed
}

export interface RuleSummary {
  id: string; adId: string; adNumber: string | null; title: string | null;
  status: RuleStatus; verifiedCount: number; failedCount: number;
  matchedComponents: number; updatedAt: string; error: string | null;
}

export interface RuleDetail extends RuleSummary {
  rule: Rule | null; verification: FieldVerification[]; adText: string;
  matches: { componentId: string; componentLabel: string; result: 'yes' | 'unknown' }[];
}

export interface Settings {
  complianceProjectKey: string | null; autoApproveVerified: boolean;
  dueSoonHours: number; dueSoonDays: number; nextAnnualMonths: number;
}

// ---- Resolver map: name → [payload, response] ----
export interface Contract {
  getCapabilities:   [void, Capabilities];
  getFleet:          [void, AircraftSummary[]];
  getAircraft:       [{ id: string }, AircraftDetail];
  createAircraft:    [{ registration: string; make?: string; model?: string; serial?: string }, AircraftSummary];
  listComponents:    [{ location?: 'spare' | 'installed' | 'all'; kind?: ComponentKind }, ComponentSummary[]];
  getComponent:      [{ id: string }, ComponentDetail];
  createComponent:   [{ kind: ComponentKind; make: string; model: string; serial: string;
                        totalHours: number; asOfDate: string; installOnAircraftId?: string }, ComponentSummary];
  previewInstall:    [{ componentId: string; aircraftId: string; date?: string }, InheritancePreview];
  installComponent:  [{ componentId: string; aircraftId: string; date: string; componentHours?: number }, AircraftDetail];
  removeComponent:   [{ componentId: string; date: string; componentHours?: number }, ComponentDetail];
  logFlight:         [{ aircraftId: string; date: string; hours: number }, AircraftSummary];
  checkDispatch:     [{ aircraftId?: string; registration?: string; plannedHours: number; flightDate?: string }, DispatchVerdict];
  dispatchForIssue:  [{ issueKey: string }, DispatchVerdict & { aircraftRegistration: string | null; plannedHours: number | null }];
  recordCompliance:  [{ componentId: string; ruleId: string; actionId: string; date: string;
                        componentHours?: number; method?: string }, ComponentDetail];
  searchFedReg:      [{ make: string; limit?: number }, FedRegResult[]];
  importAd:          [{ frDocumentNumber: string } | { pastedText: string; title?: string; effectiveDate?: string },
                      { adId: string; ruleId: string }];
  listRules:         [{ status?: RuleStatus }, RuleSummary[]];
  getRule:           [{ id: string }, RuleDetail];
  updateRule:        [{ id: string; rule: Rule }, RuleDetail];        // human edits → source 'human'
  approveRule:       [{ id: string; overrideFailed?: boolean }, RuleDetail];
  rejectRule:        [{ id: string }, RuleSummary];
  getSettings:       [void, Settings];
  saveSettings:      [Partial<Settings>, Settings];
  listProjects:      [void, { key: string; name: string; companyManaged: boolean }[]];
  seedDemo:          [void, { aircraft: number; components: number; rules: number }];
  resetDemo:         [void, { removed: boolean }];
}
export type ResolverName = keyof Contract;
```

Also export a tiny typed client helper the frontend can import:

```ts
// shared/client.ts
import { invoke } from '@forge/bridge';
import type { Contract, ResolverName, Result } from './contract';
export async function call<K extends ResolverName>(
  name: K, ...args: Contract[K][0] extends void ? [] : [Contract[K][0]]
): Promise<Result<Contract[K][1]>> {
  return invoke(name, args[0] ?? {}) as Promise<Result<Contract[K][1]>>;
}
```

**Behavioural guarantees the frontend relies on:**
- Every resolver returns `Result<T>` and never throws to the client.
- `importAd` returns immediately; extraction runs on the queue. The frontend polls `getRule` / `listRules` (every 2 s is fine).
- With the LLM unavailable, `importAd` still creates the rule as `needs_review` with an empty template, and `getCapabilities().llmAvailable` is false.
- Dates are ISO `YYYY-MM-DD`; hours are numbers with one decimal.
- All `reason`, `summary` and `message` strings come from the engine and are ready to display.

---

## 8. Placeholder UI ("Dev Console") — minimal, temporary

So the app deploys and every resolver can be tested before the real frontend exists:
- `static/app`: a plain React page listing every resolver from `Contract`, with a JSON payload box, a **Call** button and pretty-printed output. Add one-click buttons for *Seed demo*, *Get fleet*, *Check dispatch (demo)*.
- `static/panel`: shows `dispatchForIssue` output as JSON.
- No styling effort. Put a clear note at the top: "Temporary dev console — replaced by the frontend agent."

---

## 9. Ingestion, extraction, Jira, triggers, seed

### 9.1 Federal Register (`src/fedreg/client.ts`) — VERIFY parameter names
- `GET https://www.federalregister.gov/api/v1/documents.json` with `conditions[agencies][]=federal-aviation-administration`, `conditions[type][]=RULE`, `conditions[term]=<make> airworthiness directives`, `order=newest`, `per_page=20`.
- Fetch full text only from the same domain. If a document's full-text URL is on another host, return a `VALIDATION` error that suggests Paste.
- Cache by `fr_document_number`. The data is US public domain.

### 9.2 Extraction
- **sections.ts:** match AD paragraphs by heading text (Effective Date, Affected ADs, Applicability, Compliance, Required Actions), not by letter. Send only those sections to the LLM.
- **prompt.ts:** "Convert FAA AD text into JSON matching the schema. Every leaf value needs `quote`: an exact contiguous substring of the provided text. If none exists, use null and add a `conditionsNote`. Never infer numbers, serials or dates not literally in the text. Output JSON only." Include the schema and two worked examples from the hand-verified fixtures. Use temperature 0 if supported.
- **verify.ts:** normalize both sides (whitespace, quotes and dashes, lowercase). Each quote must be a substring of the AD text, and the value must be consistent with it (numbers and serial endpoints appear in the quote). Compute `quoteSpan` offsets against the **original** `adText` for highlighting.
- **Status logic:** a zod failure, any failed field, any `conditionsNote` or any `nextAnnual` → `needs_review`. Fully verified rules also go to `needs_review` unless `autoApproveVerified` is on. LLM error → `failed` with `error` set and a manual template available.
- Run extraction on `extract-queue`, because resolver timeouts are short.

### 9.3 Jira
- **Labels:** bookings link with `aw-aircraft-<REG>` and `aw-hours-<N>` (N may be decimal: `aw-hours-6.5`). Parse them in `src/jira/labels.ts`.
- **Compliance tasks:** after approval or recompute, create one Jira issue per (component × applicable action) in the configured project. Summary: `AD <num> <action> — <componentLabel>`. Body: the quoted requirement. Due date = forecast date. Labels: `airworthy`, `aw-aircraft-<REG>`. Use the `compliance_task` table so it's idempotent.
- **Validator** (`src/jira/validator.ts`): read the labels, call `checkDispatch`, and block with the first one or two reasons. **If the labels are missing, pass**, so unrelated workflows never break. VERIFY the return contract.
- `listProjects` reports `companyManaged` so the frontend can warn about validator support.

### 9.4 Daily trigger
For each distinct component make in the fleet, search the Federal Register for new ADs since the last run, import them (queued for extraction), then recompute obligations and create any new compliance tasks.

### 9.5 Demo seed (`src/demo/seed.ts`), idempotent and reversible
- 3–4 aircraft with **fictional** registrations (N734AW, N218AW, N561AW).
- Components chosen so that **real ADs from the team's fixture set** apply: real model numbers, fictional serials inside the real serial range.
- 30 days of flight logs at 0.5–2.5 h/day.
- One **spare engine** whose last compliance with a recurring AD was ~94 h ago, for the swap demo.
- One component with a **records gap**.
- Pre-approved rules for the seeded ADs (stored with real quotes).

**Never invent AD numbers, serial ranges or regulatory facts.** Fixtures come from real AD text that the team supplies in `packages/engine/test/fixtures/raw/`.

---

## 10. `HANDOFF.md` — required deliverable for the frontend agent

Create and keep it current. It must include:
1. **Status:** which resolvers work end-to-end on the dev site (✅ / ⚠️ / ❌), with notes.
2. **How to run:** install, `forge tunnel`, deploy, where the app appears in Jira.
3. **Contract deviations:** anything that differs from §7.
4. **Example payloads and responses:** a real JSON sample for each resolver (copy from the Dev Console). The frontend agent will use these as mock data.
5. **Polling and async notes** (extraction timings seen).
6. **Capability flags:** what happens when the LLM or Federal Register is unavailable.
7. **Demo walkthrough data:** which aircraft/component/AD to use for the swap scene and the blocked dispatch.
8. **Known issues and TODOs.**
9. **Validator setup steps** (for the README and the Setup screen copy).
10. **Files the frontend agent owns:** `static/app/src/**`, `static/panel/src/**`, and their package.json/vite config. It must not edit `src/`, `packages/`, `shared/` or `manifest.yml` beyond resource paths and UI module titles, without noting it in `HANDOFF.md`.

Also write `mocks/*.json` with one example response per resolver, so the frontend can build without a live backend.

---

## 11. Milestones & acceptance

**M0 — Go/No-Go (Sun evening):** deploy and install work; a Forge LLM call works; a fetch to `www.federalregister.gov` works; 10 real small-GA ADs are saved in `test/fixtures/raw/`, with team-written target rules. If extraction is usable on fewer than 7 of 10, continue anyway and rely on the review/manual path.
**M1 — Engine + contract (Sun night):** all of §6.4 green; `shared/contract.ts` and `shared/client.ts` written.
**M2 — Data + core resolvers (Mon morning):** fleet/aircraft/component/install/flight/dispatch resolvers working; Dev Console up; `mocks/` written; **early HANDOFF.md committed**.
**M3 — Extraction (Mon midday):** search, import, queue, verifier, review resolvers; `EVAL.md` generated.
**M4 — Jira + seed (Mon by 14:00):** compliance tasks, validator, daily trigger, seed/reset. **Final HANDOFF.md.** Backend handoff complete.
**M5 — Support (Mon afternoon/evening):** fix bugs the frontend agent reports; test the install on a fresh second site; write the README backend and setup sections.

**Backend acceptance (all true before handoff):**
- [ ] Every resolver in §7 returns valid `Result<T>`, checked via the Dev Console on the dev site.
- [ ] A judge-style flow works with no seed: create aircraft → create engine → paste an AD → approve → obligation appears → create spare → preview install → install → dispatch blocked with reasons.
- [ ] The engine-swap test passes and is reflected in resolver output.
- [ ] The validator blocks a labelled booking and passes an unlabelled one.
- [ ] Nothing crashes when the LLM or Federal Register is unavailable; capability flags reflect it.
- [ ] `HANDOFF.md`, `mocks/`, `EVAL.md` exist and are current.

---

## 12. Engineering rules

- Engine purity is sacred: no Forge, network or clock in `packages/engine`.
- Write tests alongside every engine function.
- Use boring, explicit code; judges read the repo.
- No secrets in the repo. No egress beyond `www.federalregister.gov`.
- If unsure about a Forge API: check the docs, spike it, then implement.
- Commit small and often. Tag `backend-handoff` at M4.
- If something threatens the timeline, flag it in `HANDOFF.md` instead of silently expanding scope.
