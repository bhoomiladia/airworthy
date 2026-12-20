# HANDOFF.md — backend → frontend

> Living document. **Current milestone: M1 complete (engine + contract; DSL frozen at 1.0.0). Next: M2 (data layer + core resolvers).** Last updated 2026-12-20.
> Sections marked _(pending)_ are filled in at M2–M4.

## 1. Status

| Area | State | Notes |
|---|---|---|
| Repo scaffold, workspaces, typecheck | ✅ | `npm test`, `npm run typecheck`, `npm run build:ui` |
| Federal Register API reachable | ✅ | Verified from Forge on the dev site: 200 in ~220 ms (resolver round trip ~1.5 s). |
| Forge LLM call | ✅ | `claude-sonnet-5-5` on the dev site: ~1 s for a 96-token prompt, returned a grounded quote. |
| Deploy + install on dev site | ✅ | Dev site: `one-atlas-e4o9r.atlassian.net` (Forge demo site). App: Apps → Airworthy. |
| AD fixtures (≥10) | ✅ 12 | `packages/engine/test/fixtures/` — **target rules are drafts; a team member must verify each one** (`verifiedBy`). |
| DSL (`packages/engine/src/dsl.ts`) | ✅ frozen | `DSL_VERSION = '1.0.0'`. Types + zod. No shape changes after M1. |
| `shared/contract.ts`, `shared/client.ts` | ✅ | §7 plus additive fields and `setApplicability` (see §3). Resolvers implement it from M2. |
| Engine (`packages/engine`) | ✅ | 103 tests (98 engine + 5 Federal Register filter). Engine coverage: 99.3% statements, 100% lines and functions, 94.7% branches. Purity is enforced by a test. |
| Federal Register client + filter | ✅ (pure parts) | `src/fedreg/`. Drops non-AD rules, proposed rules, corrections and withdrawals/rescissions. Live check: Lycoming 45/50 kept, Piper 43/50, Hartzell 43/50. Full-text import is M3. |
| Resolvers (contract §7) | ❌ | M2–M4. |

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
- Model strings may use a trailing `*` as a prefix wildcard (`O-320*`). Hartzell-style model patterns are matched literally by convention: `( )` means optional letters, and `(K,R)` means one of K/R.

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
- **Unknown obligations** (applicability unconfirmed, conditional action, rule awaiting review, event-only deadline) **warn but never block** dispatch.
- **Event thresholds:** with `first`, an event next to a number is ignored for the deadline (conservative) and shown in `eventNote` and the reason. Event-only, or `later` with an event, gives `unknown`. A recurrence that is event-only ("every oil change") is `ok` after compliance, with a reason saying to check at each event.
- **Utilization:** mean daily hours over the last 30 days. Only an aircraft with **no flight logs at all** falls back to 0.5 h/day (`utilizationIsFallback: true`). One that has logs but didn't fly recently has 0 h/day, so hour-based `forecastDate` is null.
- **Dates:** the engine takes `asOf` as an ISO date string (not a `Date`) and does all calendar math on day numbers, so there are no time-zone effects.

**DSL changes during M1:** none to the shape. The M0 additions below were final, and the DSL is frozen at `1.0.0`.

**Demo change**
- The swap scene uses a spare **propeller** (AD 2009-22-03, every 100 h), not a spare engine. None of the fixture engine ADs has a pure hourly recurring interval.

## 4. Example payloads and responses _(pending — M2; see `mocks/`)_

## 5. Polling and async notes _(pending — M3)_

## 6. Capability flags _(pending — M2)_

## 7. Demo walkthrough data _(draft)_
- **Blocked dispatch:** Hartzell compact propeller (AD 2008-13-28, 50 h / 12 months, whichever occurs first).
- **Part swap:** spare Hartzell `HC-C2YK-1BF` propeller whose last ECI under AD 2009-22-03 was ~94 h ago. Installing it on a busy aircraft leaves ~6 h, so a 6.5 h booking is blocked.
- **Supersedence (stretch):** AD 2023-05-16 replaces AD 2023-04-08 and adds six models. Both are in the fixtures.

## 8. Known issues and TODOs
- **Forge LLM response shape:** `choices[0].message.content` came back as an **array** of `{ type: 'text', text }` parts, not a string. The LLM client must accept both.
- **Custom UI build gotchas (fixed):** each UI needs its own `tsconfig.json` with `"jsx": "react-jsx"`. Without it, the root tsconfig gives the classic JSX runtime and the page fails with "React is not defined". Vite builds a single bundle with no `crossorigin` attribute (see `static/*/vite.config.ts`). Frontend agent: keep both.
- Target rules in `test/fixtures/targets/` need team verification. **Fixture tests run only for targets with `verifiedBy` set**; today all 12 are skipped. To verify one, check it against `raw/<doc>.txt`, set `"verifiedBy": "<name>"`, and optionally add `"cases": [{ "component": {kind, make, model, serial}, "expected": "yes"|"no"|"unknown" }]`.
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
I checked every fixture's title and applicability for transport-category terms (Boeing, Airbus, Embraer, Bombardier, turbofan/turbine, GE, Pratt, Rolls-Royce, CFM). **None found.**

| Make | Fixtures | Kind |
|---|---|---|
| Lycoming | 2024-25365, 2026-04281, 2026-17584, 2026-22785 | piston engines |
| Continental | 2023-02152, 2023-03796, 2023-05339, 2023-20445 | piston engines |
| Hartzell | E8-14312, E9-25290, 2013-17664 | GA propellers |
| McCauley | 2020-21440 | propeller governors |

**Gap:** there are no Cessna or Piper **airframe** ADs, so `componentKind: 'airframe'` is untested against real text. If the team wants one, candidates from the same Federal Register search are below. I haven't read these yet, so check applicability and compliance times before choosing.
- FR 2024-11143 — Piper Aircraft, Inc. Airplanes (effective 2024-06-06)
- FR 2023-27494 — Piper Aircraft, Inc. Airplanes (effective 2023-12-19)
- FR 2022-10863 — Piper Aircraft, Inc. Airplanes (effective 2022-06-27)
- FR 2026-04331 / 2026-02415 — Textron Aviation (TC previously held by Cessna) (effective 2026-03-13)
- FR 2014-02636 — Cessna Aircraft Company Airplanes (effective 2014-04-07)

The team picks the final fixture set; the demo fleet is built around it.

## 9. Validator setup steps _(pending — M4)_

## 10. Files the frontend agent owns
`static/app/src/**`, `static/panel/src/**`, and their `package.json` / `vite.config.ts` / `index.html`. Do not edit `src/`, `packages/`, `shared/` or `manifest.yml`, apart from resource paths and UI module titles, without noting it here.
