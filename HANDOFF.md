# HANDOFF.md — backend → frontend

> Living document. **Current milestone: M0 complete (go). Next: M1 (engine + contract).** Last updated 2026-12-20.
> Sections marked _(pending)_ are filled in at M2–M4.

## 1. Status

| Area | State | Notes |
|---|---|---|
| Repo scaffold, workspaces, typecheck | ✅ | `npm test`, `npm run typecheck`, `npm run build:ui` |
| Federal Register API reachable | ✅ | Verified from Forge on the dev site: 200 in ~220 ms (resolver round trip ~1.5 s). |
| Forge LLM call | ✅ | `claude-sonnet-5-5` on the dev site: ~1 s for a 96-token prompt, returned a grounded quote. |
| Deploy + install on dev site | ✅ | Dev site: `one-atlas-e4o9r.atlassian.net` (Forge demo site). App: Apps → Airworthy. |
| AD fixtures (≥10) | ✅ 12 | `packages/engine/test/fixtures/` — **target rules are drafts; a team member must verify each one** (`verifiedBy`). |
| DSL (`packages/engine/src/dsl.ts`) | ✅ draft | Types + zod. Freezes at M1. |
| Resolvers (contract §7) | ❌ | M2–M4. |

## 2. How to run

```bash
npm install
npm test                       # engine + fixture tests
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

**Planned additions**
- `setApplicability({ componentId, ruleId, applies: boolean, note })`. Many real ADs depend on part numbers or SB tables the engine can't check, so a human needs a way to resolve an `unknown` match.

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
- Target rules in `test/fixtures/targets/` need team verification.
- Federal Register `conditions[term]` search is noisy (confirmed on the dev site: 2 of 3 Hartzell results weren't ADs). The client keeps only titles that start with "Airworthiness Directives".
- Older ADs (pre-2010) put the heading before the paragraph letter ("Applicability\n(c) …"). The section splitter must handle both orders.

## 9. Validator setup steps _(pending — M4)_

## 10. Files the frontend agent owns
`static/app/src/**`, `static/panel/src/**`, and their `package.json` / `vite.config.ts` / `index.html`. Do not edit `src/`, `packages/`, `shared/` or `manifest.yml`, apart from resource paths and UI module titles, without noting it here.
