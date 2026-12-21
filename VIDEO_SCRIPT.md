# Airworthy — demo video script (target 3:30, hard limit < 5:00)

Record on **airworthy-judge-test.atlassian.net** (only the production app installed).
Narration in plain words; on-screen actions in brackets. No music, no third-party logos.

## Before you press record (10 min)
1. Airworthy → Setup → **Reset demo** → **Load demo fleet** (prop 776120 back on the shelf as a spare).
2. In AWD, create three bookings now so you don't type labels on camera:
   - `Booking N734AW 7 h` — labels `aw-aircraft-N734AW`, `aw-hours-7`
   - `Booking N734AW 5 h` — labels `aw-aircraft-N734AW`, `aw-hours-5`
   - `Booking N561AW 2 h` — labels `aw-aircraft-N561AW`, `aw-hours-2`
3. Browser at 100 % zoom, window ~1440 px wide, light mode, notifications off, close other tabs.
4. Open these tabs in order: Airworthy Fleet · AWD board · AD 2010-04-05 review.
5. Record with QuickTime (File → New Screen Recording, microphone on) or Loom. Record in short takes per scene; joining 6 clips is easier than one perfect take.

## Scene 1 — Hook (0:00–0:20)
[Airworthy Fleet page]
> "When a propeller moves from one airplane to another, its legal inspection deadline moves with it. Small flight schools and charter operators track these FAA Airworthiness Directives in spreadsheets, keyed by tail number — so when a part moves, the deadline gets lost. Airworthy tracks obligations on the part, and Jira refuses to dispatch an aircraft that isn't airworthy."

## Scene 2 — The fleet (0:20–0:45)
[Hover the three aircraft cards]
> "This is a small fleet of Cessna 152s. Every status is computed from the parts installed right now. N734AW and N218AW are airworthy. N561AW is grounded: its propeller has a recurring AD and no inspection on record, so Airworthy treats it as overdue until the last inspection is entered."

## Scene 3 — Obligations follow the part (0:45–1:30)
[Components → Propeller 776120 (Spare) → Install on… → N734AW, replace 781042 → Preview installation]
> "Now a mechanic wants to fit this spare propeller to N734AW. Before anything changes, Airworthy shows what the part brings with it: AD 2010-04-05, a hub inspection every 750 hours. This propeller has only 6 hours left — about four days at this aircraft's usage. N734AW would go from Airworthy to Attention."
[Click Confirm installation → aircraft page shows Attention]
> "Confirmed. The obligation moved with the part."

## Scene 4 — Jira enforces it (1:30–2:25)  ← the key moment
[AWD board → open "Booking N734AW 7 h" → Status → Dispatch → error appears; hold 3 seconds]
> "Here's a booking in Jira for a 7-hour flight. When the dispatcher moves it to Dispatched, Jira itself refuses — the Airworthy workflow validator says the propeller's inspection interval would be exceeded by 1 hour."
[Open the Airworthy issue panel on the same booking]
> "The panel on the booking shows the same verdict, and the longest flight allowed today: 6 hours."
[Open "Booking N734AW 5 h" → Dispatch → moves to Dispatched]
> "A 5-hour flight is fine — it goes through. The gate is precise, not just strict."
[Open "Booking N561AW 2 h" → Dispatch → refused]
> "And N561AW can't be dispatched at any duration until its records gap is closed."

## Scene 5 — Turning legal text into rules, safely (2:25–3:15)
[ADs tab → AD 2010-04-05 review: click a rule field so its quote highlights in the AD text]
> "Rules come from the AD itself. Airworthy imports ADs from the public Federal Register, and an LLM drafts a structured rule — but every field must carry a verbatim quote from the AD, and code checks that the quote exists and matches the value."
[Point at the Coverage check panel / acknowledged warnings]
> "It also checks the other direction: values in the AD that the rule doesn't use are flagged as possible omissions. A human reviews, explains or fixes them, and approves. Nothing reaches the fleet before approval — and the LLM never computes a deadline. A tested rule engine does."
[Optional 5 s: AD 2009-10-09 review showing real failed fields in red]

## Scene 6 — Close (3:15–3:35)
[Setup page → Compliance tasks, then AWD board showing the AD compliance tasks]
> "Airworthy also creates Jira compliance tasks for every applicable action and checks the Federal Register daily for new ADs. Built on Forge with Jira, a workflow validator, Forge SQL and Forge LLM. Fleet data never leaves Atlassian."
[Back to Fleet]
> "Every other tool tracks airplanes. Airworthy tracks what the law actually attaches to: the parts."

## After recording
- Trim dead air; keep total under 4 minutes.
- Upload to YouTube as **Public**, title: "Airworthy — AD compliance that follows the part (Codegeist 2026)".
- Paste the link into Devpost.
