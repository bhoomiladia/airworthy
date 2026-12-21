<p align="center"><img src="assets/logo/airworthy.svg" width="96" height="96" alt="Airworthy logo"></p>

# Airworthy

Airworthy tracks FAA Airworthiness Directive (AD) obligations per **serialized part** (engines, propellers, appliances) inside Jira.
An aircraft's status is derived from the parts installed on it, so when a part moves, its AD obligations move with it.
A Jira workflow validator refuses to dispatch a booking when the aircraft has an overdue or about-to-expire obligation.

Built on Atlassian Forge for Jira Cloud (Codegeist 2026, Apps for Specialized Industries).

**Release:** tag `v1.0.2-submission`. Production runs app version **3.2.0**, deployed from commit `8433094` (the tag adds only these docs). 3.2.0 fixes hours labels: `aw-hours-7h` is read as 7 h, and an unreadable `aw-hours-` label blocks. The fresh-site test passed on 3.0.0 (`v1.0-submission`); 3.1.0 added the logo. Jira scopes: `read:jira-work`, `write:jira-work`. Privacy policy: [PRIVACY.md](PRIVACY.md).

## Links

| What | Link |
|---|---|
| Install (Production, Jira) | [Installation link](https://developer.atlassian.com/console/install/200c4c35-0374-4fe8-b96b-f6c44d693afb?signature=AYABeB7%2FDCsQvJlHsyq60bpWMQwAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBar9IN%2BIoTpHEDQZ66KcZZAAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDL2WMWWr7RyDeJ%2BkkAIBEIA73WduRQ7qczqypsXlU%2FXe1w%2BsWXx%2BcrVPKtaeshDB%2FIiM%2BcfQmpG7hjC%2FQZVmLKHL2xWapQTzeu%2F%2FiyUAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgFXJ1cWDi2LV02Koq5EkvsMAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMIy58d9lSUNrnC%2BVDAgEQgDun1ZbhegfKxLI2SQMUXIG5oU5swZd%2B9DwBHnuuS1jBRUS%2BY%2Ff17U%2BMPYOigTcSdDpFJB%2BD14KuviVLYgAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEARRtOO4ElymIjkQs%2FoumbwYAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAwKLqcEFTZvRGIAsIcCARCAO0UNBZ4x8PHMO44NJXHxtV1E045diSbgXYNU%2FyiHTAw8yOCP2TJFuHdbg8HBw7hJtR1hTya0pW%2FCG5yaAgAAAAAMAAAQAAAAAAAAAAAAAAAAALLwGGeqKa1enadL60Iy8fP%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADJProg0a9XTiuuaXC40WvVXHoG9rPxocYqTxJ5MfHdUz%2FPV1i6eHW1NxM1ttP0sMaZNp3cdKT5l2Bncu4M29nlzDGs%3D&product=jira) |
| Source code | https://github.com/bhoomiladia/airworthy |
| Demo video | <YouTube link> |
| Marketplace review ticket | https://ecosystem.atlassian.net/browse/ECOHELP-200962 |
| Marketplace app (public once approved) | https://marketplace.atlassian.com/apps/2375896443 |
| Forge app ID | `200c4c35-0374-4fe8-b96b-f6c44d693afb` |
| Privacy policy | [PRIVACY.md](PRIVACY.md) |
| Judge setup guide | [README.md](README.md#judge-setup-guide) |
| Issues and support | https://github.com/bhoomiladia/airworthy/issues |

## Features

- **Fleet and parts:** aircraft, serialized components, install/remove history, flight logs. Hours and status are computed per part.
- **Install preview:** before a part goes on, see the obligations it brings and how much time is left on each.
- **Dispatch check:** in the app, in the Jira issue panel, and as a **workflow validator** that blocks the transition with the reason, e.g. "Propeller 776120: AD 2010-04-05 (n) interval would be exceeded by 1.0 h on this flight."
- **Records gaps:** a part with no compliance record whose first inspection may already be due is grounded until the last inspection is entered.
- **AD import:** search the Federal Register by manufacturer, or paste AD text. An LLM turns the AD into a typed rule in which every field carries a verbatim quote.
- **Quote verifier:** every quote must be found in the AD text, and every number, date, model and serial in a field must appear in its quote. Anything that fails goes to a human.
- **Coverage check:** flags values the AD states (time limits, serial ranges, models, action paragraphs) that no rule field uses: likely omissions. A reviewer can acknowledge one with a note.
- **Review and approval:** side-by-side review with the quoted AD text highlighted. Nothing affects the fleet until a person approves it.
- **Jira compliance tasks:** one issue per part and applicable AD action, with the quoted requirement, a due date and the aircraft label. Never duplicated.
- **Daily job:** looks for new ADs for the manufacturers in your fleet, imports them for review, and creates missing tasks.

## Judge setup guide

Follow these steps literally on a fresh Jira Cloud site. You need to be a site admin.

### Before you start
On a new site that includes **Service Collection**, every Jira page may redirect to **"Welcome to Service Collection"** until a first service space exists. If that happens, create any throwaway service space (e.g. `Onboarding`) when prompted. Jira then opens normally.

### 1. Install
Open the installation link, choose your site, select **Jira**, and approve the requested permissions (see [Privacy and permissions](#privacy-and-permissions)).

### 2. Create a company-managed space
Open `https://<your-site>.atlassian.net/jira/projects` → **Create** → **Software development** → **Kanban** (the card labelled **Jira**, not Jira Service Management) → **Company-managed** → name `Airworthy Demo`, key **`AWD`** → Create. The template picker may open on Service management; switch to Software development first.

### 3. Add the dispatch step and the validator to the workflow
1. In AWD: **Space settings** (bottom of the left sidebar; "Project settings" on some sites) **→ Workflows**.
2. Click the **pencil (Edit)** icon on the workflow used by **Task**. It must open the **new workflow editor** (a diagram with a side panel). If you get the old editor, use its "new editor" toggle: Forge validators can only be added in the new editor. If Jira offers to convert a simplified workflow, accept.
3. **Add status → `Dispatched`** (a new status; category "In progress" is fine).
4. **Add transition**: From **Any status**, To **Dispatched**, Name **`Dispatch`**.
5. Select the **Dispatch** transition → **Rules → Add rule → Validate details → "Airworthy — aircraft must be airworthy" → Add**. It has no settings.
6. **Update workflow** (top right) and accept the default status mapping if asked.

### 4. Set up Airworthy
Open **Apps → Airworthy → Setup**:
1. Under **Project and thresholds**, pick **AWD** → **Save settings**.
2. Under **Demo fleet**, click **Load demo fleet**. This adds three fictional aircraft (N734AW, N218AW, N561AW), their propellers and engines, a spare propeller, 30 days of flights, and two real ADs with approved rules.
3. Under **Compliance tasks**, click **Create compliance tasks**. Four AWD tasks appear, one per propeller for AD 2010-04-05 (n). Clicking it again creates none.

### 5. Demo walkthrough
1. **Swap the propeller:** **Components → propeller 776120** (the spare) **→ Install on… →** aircraft **N734AW**, **Replace on N734AW: propeller 781042**, date today **→ Preview installation →**. The preview shows "AD 2010-04-05 (n): 6.0 h left". Then **Confirm installation**.
2. **7 h booking blocked:** in AWD, **Create** a Task with labels **`aw-aircraft-N734AW`** and **`aw-hours-7`**. Transition it with **Dispatch**: it is refused with "Airworthy: N734AW is not airworthy for a 7 h flight. Propeller 776120: AD 2010-04-05 (n) interval would be exceeded by 1.0 h on this flight."
3. **5 h booking dispatched:** a Task labelled `aw-aircraft-N734AW` + **`aw-hours-5`** transitions to Dispatched.
4. **Records gap:** a Task labelled **`aw-aircraft-N561AW`** + `aw-hours-1` is refused: N561AW's propeller has no compliance record and its first inspection was already due ("records gap: enter last inspection to clear").
5. **Issue panel:** open a booking as a full issue page, click the **Apps** icon (the grid with a "+", next to the issue title) → **Airworthy dispatch check**. The panel appears under the description and shows the same verdict, with links to the compliance task.

To start the demo over: **Setup → Demo fleet → Reset demo → Confirm reset**, then **Load demo fleet**. Reset only removes demo records.

### Troubleshooting
- **The Airworthy validator is not in the rule list:** you are in the old workflow editor. Switch to the new editor (step 3.2).
- **The 7 h booking dispatches:** the swap (step 5.1) was not done. N734AW's original propeller has plenty of time left. Check that N734AW now carries propeller 776120.
- **"couldn't read planned hours from label 'aw-hours-…': use e.g. aw-hours-7"**: write the hours as a number, optionally with a trailing `h` (`aw-hours-7`, `aw-hours-6.5`, `aw-hours-7h`). Any other `aw-hours-` label blocks the booking rather than being ignored.
- **"Booking has several aircraft labels (…): keep one."** (or "several planned-hours labels"): the issue has two different `aw-aircraft-` or `aw-hours-` labels. Airworthy never guesses which one you meant. Remove one and transition again.
- **"Airworthy could not read the labels of AWD-n":** the app cannot browse issues in that space. Check that the app has access to AWD.
- **No tasks created, "No compliance project is set":** pick and save a project in Setup first.
- **A booking without `aw-aircraft-` passes:** by design. Issues that are not bookings are never blocked.

## How it works

```
Federal Register API ──► AD text ──► Forge LLM ──► typed rule (every field quoted)
                                                      │
                                     quote verifier + coverage check ──► human review ──► approved rule
                                                                                           │
 install/remove events, flights, compliance records ──► pure rule engine ◄────────────────┘
                                                            │
                     fleet status · install preview · dispatch verdict · Jira tasks · workflow validator
```

- **Engine** (`packages/engine`): pure TypeScript with no Forge, network or clock (the date is always passed in). It matches rules to parts by make, model and serial; computes part hours from the install log and flights; evaluates first and recurring deadlines ("whichever first/later", hours and calendar), records gaps, forecasts and dispatch. **The LLM never computes a deadline.**
- **Resolvers** (`src/resolvers`): one typed contract (`shared/contract.ts`), shared by the UI and the backend. Every call returns a `Result` and never throws to the UI.
- **Extraction** (`src/extract`): the AD's regulatory sections go to Forge LLM with the rule schema and two worked examples. Malformed output gets one repair attempt. Extraction runs on a Forge queue, because resolvers have short timeouts.
- **Verifier** (`src/extract/verify.ts`): each quote must occur in the AD (normalized whitespace, quotes, dashes, case), and the field's value must be consistent with it.
- **Coverage check** (`src/extract/coverage.ts`): the reverse direction. Values in the AD's applicability and compliance paragraphs that no field uses become review warnings.
- **Validator** (`src/jira/validator.ts`): reads `aw-aircraft-<REG>` / `aw-hours-<N>` labels (`<N>` may end in `h`; an unreadable hours label blocks) (from the transition screen, or the stored issue) and runs the same dispatch check.
- **Data** (`src/db`): Forge SQL. Demo rows are flagged, so a reset removes only demo data.

## Forge modules used

| Module | Use |
|---|---|
| `jira:globalPage` | The Airworthy app (Custom UI): fleet, components, ADs, setup |
| `jira:issuePanel` | Dispatch check on booking issues |
| `jira:workflowValidator` | Blocks the dispatch transition (Forge preview module; company- and team-managed) |
| `scheduledTrigger` | Daily AD search and task creation |
| `consumer` (+ `@forge/events` queue) | Background LLM extraction and task creation |
| `sql` | Forge SQL storage |
| `llm` | Forge LLM (Claude) for AD extraction |
| `function` | Resolver, validator, daily and queue handlers |
| Custom UI `resources` | Global page and issue panel bundles |

Runtime: `nodejs22.x`. Scopes: `read:jira-work`, `write:jira-work`. Egress: `www.federalregister.gov` only.

## Privacy and permissions

The only outside request is a read-only search of the public Federal Register: a manufacturer name such as 'McCauley' (the name you type, or, for the daily check, the makes in your fleet) or an AD's Federal Register document number. No fleet records, registrations, serial numbers, account IDs or Jira content are ever sent outside Atlassian.

- **Only public data is fetched:** the only outbound requests go to `www.federalregister.gov`. They carry a manufacturer name (search) or a Federal Register document number (fetch), plus a generic app User-Agent. No registrations, serials, fleet records or user details are sent.
- **Fleet data stays in Atlassian:** it is stored in Forge SQL. AD text, which is public, is sent to Forge LLM, which is hosted by Atlassian. Fleet data is not sent to the LLM.
- **No personal data** beyond Atlassian account IDs, recorded for who approved a rule, decided applicability or acknowledged a warning.
- **Scopes** asked at install: `read:jira-work` (read issues and their labels; list spaces) and `write:jira-work` (create compliance tasks).
- **Full policy:** [PRIVACY.md](PRIVACY.md) (data stored, where, LLM use, deletion on uninstall, contact).

## Tests and evaluation

- **267 passing tests** (28 files, `npm test`; 1 placeholder skipped). Engine coverage (`packages/engine/src`): **98.97 % statements, 95.46 % branches, 100 % functions, 100 % lines**.
- **Extraction eval** ([EVAL.md](EVAL.md)): 13 real FAA ADs run through the live Forge LLM pipeline.
  - 13/13 outputs were valid rules.
  - 160/165 fields (97 %) passed the quote verifier.
  - 129/162 scored fields (80 %) match the target rules.
  - 4/13 rules had at least one failed field and went to a human.
  - Mean extraction time: 13.8 s.
  - **Targets: 1 of 13 targets verified (the demo AD); the rest are drafts.** For a draft target, a "difference" can be an extraction error or a target error.
- **Real Jira check** (dev site): the 7 h booking was blocked with the expected reason, the 5 h booking dispatched, and an N561AW booking was blocked by its records gap.

## Disclaimer

Airworthy is a hackathon project. It is **not** an FAA-approved maintenance tracking system, and it does not replace the AD text, the maintenance records, or the judgment of a certificated mechanic or inspector. Every rule must be checked against the official AD before it is approved. The demo aircraft and serial numbers are fictional; the ADs are real.

## Development

```bash
npm install
npm test              # unit tests
npm run typecheck
npm run build:ui      # Custom UI bundles
npx forge deploy      # use the pinned Forge CLI (npx), not a global one
```

See [HANDOFF.md](HANDOFF.md) for the backend contract and status, and [EVAL.md](EVAL.md) for the extraction evaluation.
