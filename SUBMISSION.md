# Airworthy: Devpost submission draft

**Category:** Apps for Specialized Industries

**Release:** tag `v1.0.2-submission`; production app version 3.2.0, deployed from commit `8433094` (hours-label fix: `aw-hours-7h` is read as 7 h; an unreadable `aw-hours-` label blocks). Logo: `assets/logo/` (SVG master, 128 and 256 px PNGs).

## Links

| What | Link |
|---|---|
| Install (Production, Jira) | see "Installation link" below |
| Source code | https://github.com/bhoomiladia/airworthy |
| Demo video | <YouTube link> |
| Marketplace review ticket | https://ecosystem.atlassian.net/browse/ECOHELP-200962 |
| Marketplace app (public once approved) | https://marketplace.atlassian.com/apps/2375896443 |
| Forge app ID | `200c4c35-0374-4fe8-b96b-f6c44d693afb` |
| Privacy policy | [PRIVACY.md](PRIVACY.md) |
| Judge setup guide | [README.md](README.md#judge-setup-guide) |
| Issues and support | https://github.com/bhoomiladia/airworthy/issues |

## Installation link

Production · Jira (distribution: sharing with anyone):

https://developer.atlassian.com/console/install/200c4c35-0374-4fe8-b96b-f6c44d693afb?signature=AYABeB7%2FDCsQvJlHsyq60bpWMQwAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBar9IN%2BIoTpHEDQZ66KcZZAAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDL2WMWWr7RyDeJ%2BkkAIBEIA73WduRQ7qczqypsXlU%2FXe1w%2BsWXx%2BcrVPKtaeshDB%2FIiM%2BcfQmpG7hjC%2FQZVmLKHL2xWapQTzeu%2F%2FiyUAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgFXJ1cWDi2LV02Koq5EkvsMAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMIy58d9lSUNrnC%2BVDAgEQgDun1ZbhegfKxLI2SQMUXIG5oU5swZd%2B9DwBHnuuS1jBRUS%2BY%2Ff17U%2BMPYOigTcSdDpFJB%2BD14KuviVLYgAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEARRtOO4ElymIjkQs%2FoumbwYAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAwKLqcEFTZvRGIAsIcCARCAO0UNBZ4x8PHMO44NJXHxtV1E045diSbgXYNU%2FyiHTAw8yOCP2TJFuHdbg8HBw7hJtR1hTya0pW%2FCG5yaAgAAAAAMAAAQAAAAAAAAAAAAAAAAALLwGGeqKa1enadL60Iy8fP%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADJProg0a9XTiuuaXC40WvVXHoG9rPxocYqTxJ5MfHdUz%2FPV1i6eHW1NxM1ttP0sMaZNp3cdKT5l2Bncu4M29nlzDGs%3D&product=jira

Install on a Jira Cloud site where you are a site admin, then follow the Judge setup guide in README.md.

**Tagline:** AD compliance that follows the part, and a Jira workflow that won't dispatch an aircraft that isn't airworthy.

## The problem

FAA Airworthiness Directives (ADs) are legally binding inspection and replacement requirements. Many apply to a specific engine, propeller or appliance model and serial range, not to an aircraft. Parts move: a propeller comes off one aircraft, sits in stores, and goes on another, and it brings its open obligations with it. Small operators often track this in spreadsheets, keyed by aircraft. When a part moves, the link between the part, its AD history and its next deadline can get lost.

ADs are also long legal documents. Turning one into "inspect every 750 operating hours, first inspection at the later of 1,500 hours or 50 hours after the effective date, for these serials" is careful, error-prone reading.

## Who it's for

Small charter operators, flight schools and maintenance shops already running bookings or work in Jira, and the mechanics, maintenance controllers and dispatchers there.

## What it does

- **Tracks AD obligations per serialized part.** An aircraft's status is derived from what is installed on it, from an install/remove log. Move a part and its obligations move with it.
- **Previews an install** before it happens: the obligations the part brings and the time left on each.
- **Blocks unsafe dispatch in Jira.** A workflow validator reads a booking's `aw-aircraft-<REG>` and `aw-hours-<N>` labels and refuses the transition when the flight would exceed an AD limit, when an obligation is overdue, or when there is a records gap. It gives the reason, e.g. "Propeller 776120: AD 2010-04-05 (n) interval would be exceeded by 1.0 h on this flight." The same check appears in an issue panel on the booking.
- **Imports ADs** from the Federal Register, or from pasted text, and drafts a typed rule with an LLM. Every field carries a verbatim quote from the AD.
- **Checks the draft in both directions.** A quote verifier proves each field is grounded in the AD text. A coverage check flags values the AD states that the rule doesn't use (likely omissions).
- **Creates Jira compliance tasks**, one per part and applicable AD action, with the AD's own words and a due date. Never duplicated.
- **Checks daily** for new ADs for the manufacturers in the fleet and queues them for review.

## How it works

1. **Ingestion:** the Federal Register API is searched by manufacturer. Proposed rules, corrections and withdrawals are filtered out, and the AD's full text is fetched.
2. **Extraction:** the regulatory sections go to Forge LLM with the rule schema and two worked examples. The output must match a strict schema (zod); malformed output gets one repair attempt.
3. **Verification:** each field's quote must occur in the AD, and its numbers, dates, models and serial endpoints must appear in that quote. The coverage check then scans the AD's applicability and compliance paragraphs for time limits, serial ranges, models and action paragraphs that no field uses.
4. **Human review:** a reviewer sees each field next to its highlighted quote, fixes or overrides failures, acknowledges coverage warnings with a note, and approves. Nothing reaches the fleet before approval.
5. **Engine:** a pure TypeScript rule engine computes part hours, first and recurring deadlines ("whichever occurs first/later", hours and calendar), records gaps, forecasts and the dispatch verdict. **The LLM never computes a deadline.**
6. **Jira:** the validator, issue panel and compliance tasks all use the same engine result.

## Tech: Forge modules

`jira:globalPage` (Custom UI app), `jira:issuePanel` (dispatch check on bookings), `jira:workflowValidator` (blocks the dispatch transition), `scheduledTrigger` (daily AD check), `consumer` with an `@forge/events` queue (background extraction and task creation), `sql` (Forge SQL), `llm` (Forge LLM), `function` handlers, and Custom UI `resources`. Node.js 22 runtime. Jira scopes: `read:jira-work` (read booking labels, list projects) and `write:jira-work` (create compliance tasks). The only egress is `www.federalregister.gov`, for public AD text. Fleet data stays in Forge SQL; only public AD text goes to Forge LLM. Privacy policy: `PRIVACY.md`. The only outside request is a read-only search of the public Federal Register: a manufacturer name such as 'McCauley' (the name you type, or, for the daily check, the makes in your fleet) or an AD's Federal Register document number. No fleet records, registrations, serial numbers, account IDs or Jira content are ever sent outside Atlassian.

## What's verified by code vs reviewed by a human

| By code | By a human |
|---|---|
| Every deadline, hour count, forecast and dispatch verdict (the engine; 267 passing tests in the repo, engine coverage 98.97 % statements / 95.46 % branches / 100 % functions and lines) | Approving each AD rule before it affects the fleet |
| Each rule field's quote exists in the AD and matches its value (quote verifier) | Fixing or overriding fields the verifier fails |
| Values in the AD that no field uses are flagged (coverage check) | Deciding whether a flagged value is an omission or acknowledging it with a note |
| Rule shape (strict schema), and serial filters that would match nothing | Applicability the engine can't check (conditions notes, "may apply" matches) |
| No duplicate Jira tasks; the validator never guesses between conflicting labels | Recording completed inspections as compliance records |

**Extraction eval** (13 real FAA ADs, live Forge LLM): 13/13 valid rules; 160/165 fields (97 %) passed the quote verifier; 129/162 scored fields (80 %) match the target rules (**1 of 13 targets verified (the demo AD); the rest are drafts**); 4/13 rules had a failed field and went to a human; 13.8 s mean extraction time. This is why every extracted rule goes to human review by default.

**Real Jira check:** on a test site, a 7 h booking for N734AW was blocked with the expected reason, a 5 h booking dispatched, and a booking for N561AW was blocked by its records gap.

## Challenges

- **Grounding the LLM:** a model can produce a plausible number that isn't in the AD. Requiring a verbatim quote per field, and checking the value against the quote, made unsupported values visible. The verifier caught serial filters that would silently match nothing, and wildcard model patterns the text didn't support.
- **Omissions:** a quote check can't see what the model left out. The coverage check closes part of that gap: in a mutation test on the fixture rules it caught 12/12 dropped actions, 1/1 dropped serial range and 470/476 dropped models. It doesn't scan dates, single serials or serial tables.
- **Missing history:** a part with no compliance record may already be past its first inspection. Rather than assume either way, the engine bounds the part's hours on the AD's effective date and uses the earliest possible deadline. If that has passed, the part is grounded as a records gap until its last inspection is entered.
- **Forge constraints:** short resolver timeouts (extraction moved to a queue), an hourly LLM quota (retries and capped daily imports), and the workflow validator being a preview module that is only configurable in the new workflow editor.

## What's next

- Verify the remaining 12 fixture target rules with a certificated mechanic, and re-run the eval against verified targets.
- Prompt improvements found in the eval (whole-sentence quotes for dates, suffix-only serial filters, exact model lists).
- Coverage for dates, single serials and serial tables.
- Updating a task's aircraft label when its part moves, and closing tasks when compliance is recorded.

## Disclaimer

Airworthy is a hackathon project, not an FAA-approved maintenance tracking system. It does not replace the AD text, maintenance records, or a certificated mechanic's judgment. Demo aircraft and serials are fictional; the ADs are real.

## Marketplace

Submitted for Marketplace listing on 21 Dec 2026 (free Forge app, Jira Cloud), for the "Best Marketplace published app" bonus prize.

- Review ticket: https://ecosystem.atlassian.net/browse/ECOHELP-200962
- Listing (public once approved): https://marketplace.atlassian.com/apps/2375896443
