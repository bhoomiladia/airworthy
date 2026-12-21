# Devpost form — copy-paste by field

**Project name:** Airworthy

**Elevator pitch (≤200 chars):** FAA airworthiness directives tracked on the parts they apply to, so obligations move when parts move — and a Jira workflow that refuses to dispatch an aircraft that isn't airworthy.

**Category:** Apps for Specialized Industries
**Bonus prize:** Best Marketplace published app
**Marketplace review ticket:** https://ecosystem.atlassian.net/browse/ECOHELP-200962

**Installation link:** see SUBMISSION.md → "Installation link" (Production · Jira)
**Video:** <YouTube link>
**Code:** https://github.com/bhoomiladia/airworthy
**Forge app ID:** 200c4c35-0374-4fe8-b96b-f6c44d693afb

**Built with:** atlassian-forge, jira, forge-sql, forge-llm, typescript, react, node.js, vitest, zod, federal-register-api

---

## Inspiration
Airworthiness Directives are legally binding FAA orders: "inspect this propeller hub every 750 hours", "replace this part within 12 months". Many apply to a specific engine, propeller or appliance by model and serial number — not to an aircraft. But small operators usually keep their records keyed by tail number. When a propeller comes off one airplane, sits on a shelf, and goes onto another, its inspection history and next deadline can quietly fall out of sync. We wanted a tool where the obligation follows the part, and where the place bookings already live — Jira — can say no.

## What it does
- Tracks AD obligations on each serialized part; an aircraft's status is derived from what's installed on it right now.
- Previews an install: the obligations a part will bring and the time left on each, before anything changes.
- Blocks unsafe dispatch in Jira: a workflow validator reads a booking's aircraft and planned-hours labels and refuses the transition if the flight would exceed an AD limit, an obligation is overdue, or there's a records gap — with a plain-English reason. The same verdict appears in an issue panel, including the longest flight allowed today.
- Imports ADs from the public Federal Register (or pasted text) and drafts a typed rule with Forge LLM; every field carries a verbatim quote from the AD.
- Verifies the draft both ways: a quote verifier proves each field is grounded; a coverage check flags values in the AD that the rule doesn't use. A human reviews and approves before anything affects the fleet.
- Creates Jira compliance tasks per part and AD action (never duplicated) and checks the Federal Register daily for new ADs.

## How we built it
A Forge app on Jira: a Custom UI global page, an issue panel, a workflow validator, a scheduled trigger, a queue consumer, Forge SQL and Forge LLM. The core is a pure TypeScript rule engine (no Forge, network or clock inside it) that computes part hours across install/remove history, first and recurring deadlines ("whichever occurs first/later", hours and calendar), records gaps, forecasts and dispatch verdicts. The LLM only translates AD text into the rule format; it never computes a deadline. The only outside request is a read-only search of the public Federal Register.

## Challenges we ran into
- Grounding the LLM: a model can produce a plausible number that isn't in the AD. Requiring a quote per field and checking the value against the quote made unsupported values visible.
- Omissions: a quote check can't see what the model left out, so we added a coverage check. In a mutation test on our fixtures it caught 12/12 dropped actions, 1/1 dropped serial range and 470/476 dropped models.
- Missing history: a part with no inspection record might already be past its first inspection. The engine bounds the part's possible hours on the AD's effective date and uses the earliest possible deadline; if that has passed, the part is grounded until its last inspection is entered.
- Forge constraints: short resolver timeouts (extraction moved to a queue), LLM quotas, and a workflow validator that's only configurable in Jira's new workflow editor.

## Accomplishments that we're proud of
- Jira itself refuses to dispatch an aircraft that would exceed an AD limit — tested end to end on a clean site installed from the distribution link.
- 267 passing automated tests; engine coverage ~99% of statements.
- Extraction eval on 13 real FAA ADs with the live Forge LLM: 13/13 valid rules, 97% of fields grounded by the quote verifier, 80% of scored fields match our target rules. 1 of 13 targets verified (the demo AD); the rest are drafts.
- Every extracted rule is traceable to the exact sentence of the AD it came from.

## What we learned
That with legal text, the hard part isn't extraction — it's proving what was extracted and noticing what wasn't. And that putting a deterministic engine between an LLM and a safety decision is what makes the LLM useful.

## What's next for Airworthy
- Verify the remaining 12 evaluation targets with a certificated mechanic and re-run the extraction eval.
- Coverage for dates, single serials and serial tables.
- Move a compliance task's aircraft label when its part moves; close tasks when compliance is recorded.
- Other regulators (e.g. EASA) and life-limited parts using the same parts-first engine.

## Disclaimer
Airworthy is a hackathon project, not an FAA-approved maintenance tracking system. It doesn't replace the AD text, maintenance records, or a certificated mechanic's judgment. Demo aircraft and serials are fictional; the ADs are real.
