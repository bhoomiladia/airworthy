# FRONTEND.md — Airworthy UI · Agent 2 of 2

> **You are the FRONTEND agent.** A different agent has already built the backend in this repository using `BACKEND.md`.
> Your job: build the **real user interface**, replacing the temporary Dev Console, using only the backend's published contract.
> Sections marked **FIXED** are constraints. Everything else is direction, not prescription: you have real creative latitude, so make it better than described.

---

## 0. Read these first, in this order

1. **`HANDOFF.md`**: what works, contract deviations, example payloads, demo data, known issues. **It overrides this file wherever they conflict.**
2. **`shared/contract.ts`**: the only API you may use. Import its types; never redefine them.
3. **`shared/client.ts`**: the typed `call(name, payload)` helper. Use it for every backend call.
4. **`mocks/*.json`**: sample responses for building screens before or without a live backend.
5. Skim `BACKEND.md` §1 (product) and §6.2 (Rule DSL) for context only.

### Ownership (FIXED)
- **You own:** `static/app/src/**`, `static/panel/src/**`, and their `package.json`, Vite and TS config.
- **Do not edit:** `src/`, `packages/`, `shared/`, `manifest.yml` (except resource paths and UI module titles if truly needed).
- If the backend is missing something you need, **don't implement backend logic in the UI.** Add an entry under **"Frontend requests"** in `HANDOFF.md`, use mock data behind a clearly marked `TODO(backend)`, and move on.
- Never compute deadlines, statuses or verdicts in the UI. Display what the backend returns.

### Deadline
Final submission **23 Dec 2026, 01:30 IST** (team target 00:30). The UI must be demo-ready by **Mon 22 Dec ~21:00 IST** for video recording.

---

## 1. Product in one breath

Airworthy tracks FAA Airworthiness Directive (AD) obligations on **serialized parts** (engines, propellers, appliances), not aircraft. An aircraft's status is derived from the parts installed on it right now. When a part moves, its obligations move with it. *"Obligations follow the part."*

## 2. Design goal

A flight-school maintenance lead opens Airworthy and understands **in five seconds** which aircraft can fly today, which can't, and **why**. A hackathon judge remembers the moment a swapped engine turns an aircraft amber.

The judging criterion this serves is **Design**: *"a complete, coherent product experience, not just a technical proof of concept."* Completeness beats flourish: every screen needs loading, empty, error and success states.

## 3. Personality

- **Calm authority.** Safety tooling that feels like a well-run hangar: orderly, legible, quietly confident. Not a startup dashboard, not cockpit cosplay.
- **Evidence first.** Every verdict traces to its source in one click: status → obligation → AD → highlighted quote.
- **Plain language.** "Due in 31.4 flight hours (about 9 Jan at current pace)" beats "TTL 31.4h".
- **Native to Jira**, earning attention through clarity and a few signature moments.

You choose layout, hierarchy, iconography, micro-interactions, empty-state illustrations, how to visualise time and parts, and copy tone within the above.

---

## 4. FIXED constraints

| Constraint | Detail |
|---|---|
| Framework | Forge **Custom UI**, React + Vite + TypeScript for the global page (`static/app`). The issue panel (`static/panel`) is Custom UI or UI Kit. |
| Components | Prefer **Atlaskit** (`@atlaskit/*`) and design tokens (`@atlaskit/tokens`). VERIFY token/theme setup for Custom UI in the Forge docs. |
| Theming | Must look right in Jira **light and dark** mode. Use tokens, not hard-coded hex. |
| External assets | Forge Custom UI runs under a strict CSP: **no CDN fonts, scripts or images.** Bundle everything. VERIFY CSP rules if you need inline styles or images. |
| Backend access | Only through `call()` from `shared/client.ts`. No direct external URLs. |
| Status display | Never colour alone: icon + label + colour. `ok` → green "Airworthy", `attention` → amber "Attention", `grounded` → red "Grounded", `unknown` → grey "Needs review". |
| Accessibility | Keyboard operable, visible focus, labelled controls, WCAG AA contrast, respect `prefers-reduced-motion`. |
| Data honesty | Never show a number the backend didn't return. Show unknown as unknown. Show engine `reason`, `summary` and `message` strings verbatim. |
| Async | `importAd` returns immediately; poll `getRule`/`listRules` about every 2 s while a rule is `queued`/`extracting`; stop on terminal states. |
| Capabilities | Call `getCapabilities` on load. If `llmAvailable` or `fedRegReachable` is false, show a banner and steer users to the manual path; never dead-end. |
| Disclaimer | In Setup and a footer: *"Airworthy assists record-keeping. It does not determine airworthiness. AD applicability and compliance must be confirmed by appropriately certificated personnel."* |
| Imagery | No manufacturer logos or third-party trademarks as imagery. Any aircraft illustration must be abstract/generic SVG. |
| Performance | Lean main bundle; code-split heavy views (Review screen). It should feel instant. |

---

## 5. Information architecture

```
Airworthy (Jira global page)
├─ Fleet              ← default landing
├─ Aircraft/:id       ← drill-down
├─ Components         ← all parts incl. spares; Component/:id
├─ ADs                ← Search · Paste · Review queue · Rule detail
└─ Setup              ← first-run checklist · project config · validator guide · demo data · about
Issue panel (booking issues): Dispatch check
```
The navigation pattern is your call. Deep-linkable routes are a plus (VERIFY Forge `router`/`view` APIs).

---

## 6. Screens

For each screen: **intent**, the **resolvers** to use, what it **must show**, and **room to play**.

### 6.1 Fleet (landing)
- **Resolvers:** `getCapabilities`, `getFleet`, `logFlight`, `createAircraft`, `checkDispatch`.
- **Must show per aircraft:** registration, make/model, status, `worstObligation.reason` with a plain countdown, open obligations count, installed components count, utilization (marked when `utilizationIsFallback`).
- **Fleet summary:** counts by status; the nearest forecast date across the fleet.
- **Actions:** Add aircraft · Log flight · Check dispatch · Open.
- **Room to play:** cards vs. dense table toggle; a "next 30 days" horizon strip of all forecast dates; sort by urgency.

### 6.2 Aircraft detail
- **Resolvers:** `getAircraft`, `listComponents({location:'spare'})`, `previewInstall`, `installComponent`, `removeComponent`, `logFlight`, `checkDispatch`.
- **Must show:** a parts tree (`components`) with per-part status; an obligations table (component, AD, action, remaining h, remaining days, forecast date, status, source quote on hover/expand); the install/remove `history`; recent flights and utilization.
- **Actions:** Install component (→ Inheritance Preview) · Remove · Log flight · Check dispatch.
- **Room to play:** an abstract aircraft schematic with slots (engine, prop, appliances); obligation bars running toward their due points.

### 6.3 ⭐ Inheritance Preview (signature moment #1)
- **Resolvers:** `previewInstall` → (Confirm) `installComponent`.
- **Must show:** the component and where it comes from (`from`); every item in `broughtObligations` with last compliance (date, hours, previous aircraft), interval, and remaining hours/days at the target; `recordsGaps` prominently in red; `statusBefore → statusAfter`; the backend `summary` sentence at the top; Confirm / Cancel.
- **Room to play:** animate obligations travelling from source to target; a "today vs. after install" split.
- **Bar:** screenshot-worthy. Spend real time here.

### 6.4 ⭐ Dispatch check (signature moment #2)
- **Where:** Fleet, Aircraft detail, and the **issue panel**.
- **Resolvers:** `checkDispatch` (global page); `dispatchForIssue({issueKey})` in the panel (the issue key comes from the Forge view context, VERIFY).
- **Must show:** a big **Cleared** / **Blocked** verdict; every `reasons[]` message verbatim, `block` vs `warn` styled differently, each linking to its obligation/component; the margin after the flight where provided.
- **Panel specifics:** if the issue has no `aw-aircraft-*` label (`aircraftRegistration` null), explain how to link a booking (`aw-aircraft-N734AW`, `aw-hours-6.5`) and offer a manual aircraft + hours check.
- **Room to play:** a pre-flight-checklist feel that ticks through each installed component.

### 6.5 Components
- **Resolvers:** `listComponents`, `getComponent`, `createComponent`, `recordCompliance`.
- **Must show:** kind, make/model, serial, location (registration or "Spare"), total hours, status, open obligations. Detail: the `movements` history across aircraft (the proof of the core idea), `compliance` records, `obligations`.
- **Actions:** Add component (optionally install immediately) · Record compliance · Install on…
- **Room to play:** a movement timeline that draws the part hopping between aircraft.

### 6.6 ADs — Search, Paste, Review queue
- **Resolvers:** `searchFedReg`, `importAd`, `listRules`, `getRule`, `updateRule`, `approveRule`, `rejectRule`.
- **Search:** by make; results with title, AD number, effective date, "Imported" badge; Import.
- **Paste:** text area + optional title/effective date → Extract. It must always be available, and it's the main path when `fedRegReachable` is false.
- **Queue:** per-rule live status (Queued → Extracting → Needs review / Approved / Failed) with verified/failed counts.
- **⭐ Review screen (signature moment #3 — trust):**
  - Split view: `adText` on one side, the structured `rule` as an editable form on the other.
  - Selecting a rule field highlights its `quoteSpan` in the AD text. Selecting AD text can fill or correct a field.
  - Field states from `verification[]`: verified, failed (red + `reason`), human-edited.
  - Header counts: "11 verified · 1 failed · 0 unverified accepted".
  - Approve is disabled while fields fail, unless the user explicitly overrides (`approveRule({overrideFailed:true})` with a confirm dialog).
  - After approval: show `matches` ("Applies to 2 components in your fleet") with links.
  - With the LLM unavailable or the rule `failed`: the same form works as a manual rule editor.
- **Room to play:** this is where judges decide whether it's "just an AI wrapper". Make the grounding undeniable and delightful.

### 6.7 Setup
- **Resolvers:** `getCapabilities`, `getSettings`, `saveSettings`, `listProjects`, `seedDemo`, `resetDemo`.
- **Must include:** a first-run checklist (add aircraft → add engine → import an AD → approve → run a dispatch check) tracking completion; a compliance/booking project picker with a warning if not `companyManaged`; a numbered validator setup guide (text from `HANDOFF.md`); Load demo fleet / Reset demo; the auto-approve toggle (off by default) and due-soon thresholds; a privacy note ("Only public Federal Register data is fetched. Your data stays in Atlassian."); the disclaimer.

### 6.8 First-run and empty states
A judge installs onto an empty site, and the first screen decides the Design score.
- Empty Fleet: one sentence explaining the idea, plus **Load demo fleet** and **Add my first aircraft**.
- Every list (components, rules, history, compliance) has a purposeful empty state with the next action.

---

## 7. States every view must handle (FIXED)

| State | Requirement |
|---|---|
| Loading | Skeletons for lists and tables. |
| Empty | Purposeful message + primary next action. |
| Error | Human message from `error` + retry. Never a blank panel. Handle `code` (`NOT_FOUND`, `VALIDATION`, `UNAVAILABLE`…). |
| Partial / unknown | Unknown applicability, fallback utilization, missing labels: visible, explained, non-blocking. |
| Success | Flag/toast after writes (install, compliance, approval, seed). |
| Degraded | A banner when capabilities are off, plus the manual path. |

---

## 8. Copy guidelines

- Lead with the verdict, then the reason.
- Hours to one decimal ("h" or "flight hours"). Dates as "9 Jan" in tables, full date in tooltips.
- Say "about" for forecasts.
- Tooltips for jargon: AD, TIS, interval, recurring, records gap.
- Never say "certified", "FAA-approved" or "compliant" as a guarantee. Use "recorded", "on record", "appears due".

---

## 9. Creative latitude — explicitly invited

Once the FIXED items and all states are done, pick any of these or better ideas of your own:
- A fleet-wide "airworthiness horizon" timeline.
- Parts as slots on an abstract aircraft schematic.
- Motion showing obligations transferring on install (reduced-motion safe).
- Keyboard shortcuts (e.g. `d` = dispatch check, `/` = search).
- Restrained, satisfying feedback when an obligation is cleared.
- A 60-second **guided demo overlay** a judge can follow, using the demo data named in `HANDOFF.md`.

**Don't:** add product features outside scope, add charts that don't help a decision, use external assets, or trade clarity for spectacle.

---

## 10. Working method

1. Read `HANDOFF.md`; run the app; open the Dev Console to see live data.
2. Build the shell, routing, theme and `getCapabilities` banner.
3. Build every screen against `mocks/*.json` first, then switch to live `call()`. Use a single `USE_MOCKS` flag, off for submission.
4. Order: Fleet → Aircraft detail → **Inheritance Preview** → **Dispatch (page + panel)** → Components → ADs + **Review** → Setup → polish → creative extras.
5. Remove the Dev Console from the shipped build, or hide it behind a `?dev=1` toggle.
6. `npm run build` for both `static/app` and `static/panel`, then `forge deploy`. Test on the dev site in light and dark mode.
7. Record progress and any backend requests in `HANDOFF.md` under **"Frontend status"**.

---

## 11. Definition of done (frontend)

- [ ] Fresh install → empty Fleet with first-run guidance → Load demo → every screen populated with live data (no mocks).
- [ ] A judge can complete this unaided on their own data: add aircraft → add engine → paste an AD → review & approve → see the obligation → add a spare → install with preview → dispatch check → see the block reason.
- [ ] The issue panel works on a labelled booking and guides the user on an unlabelled one.
- [ ] Inheritance Preview, Dispatch and Review are polished enough to screenshot for the video.
- [ ] Light and dark mode verified; keyboard pass done; no console errors; reduced-motion respected.
- [ ] Every view has loading, empty, error and success states.
- [ ] Degraded mode (LLM / Federal Register off) still lets the user finish the flow manually.
- [ ] Disclaimer in Setup and the footer. `USE_MOCKS` off. Dev Console hidden.
