# AD fixtures

Real FAA Airworthiness Directives, fetched from the Federal Register API (US public domain).

- `html/` — the Federal Register `raw_text_url` response, as downloaded.
- `raw/` — the same text cleaned to plain text (HTML tags and NUL bytes removed, entities decoded). This is the `adText` the extractor and verifier see.
- `targets/` — the expected `Rule` for each AD. **Drafted by the backend agent from the AD text; `verifiedBy: null` until a team member checks it.** `fixtures.test.ts` checks that every target parses and that every quote is grounded in `raw/`.

| FR doc | AD | Make / kind | What it exercises |
|---|---|---|---|
| **2010-3113** | **2010-04-05** | McCauley propeller | **DEMO AD.** Model only (all serials); later of 1,500 h TSN or 50 h, then every 750 h. Supersedes 2003-12-05 |
| E8-14312 | 2008-13-28 | Hartzell propeller | Recurring 50 h / 12 mo whichever first; non-suffix serial filter  |
| E9-25290 | 2009-22-03 | Hartzell propeller | Initial 50 h, then every 100 h after last ECI  |
| 2013-17664 | 2013-15-04 | Hartzell propeller | One-time, 12 months; part-number condition |
| 2020-21440 | 2020-19-06 | McCauley governor | Explicit serial range 170061–180501 + SB-table excludes; 50 h / 24 mo |
| 2023-02152 | 2023-02-12 | Continental engine | Three conditional actions, 30 days |
| 2023-03796 | 2023-04-08 | Continental engine | Before further flight; 144 models. Superseded by 2023-05-16 |
| 2023-05339 | 2023-05-16 | Continental engine | Supersedes 2023-04-08 (+6 models) |
| 2023-20445 | 2023-17-04 | Continental engine | 50 h or next oil change (event threshold) |
| 2024-25365 | 2024-21-02 | Lycoming engine | Event-driven repeat (every oil change). Superseded by 2026-04-11 |
| 2026-04281 | 2026-04-11 | Lycoming engine | Supersedes 2024-21-02 |
| 2026-17584 | 2026-17-10 | Lycoming engine | Conditional compliance times; 162 models. Superseded by 2026-22-13 |
| 2026-22785 | 2026-22-13 | Lycoming engine | Group 1/2 conditions; supersedes 2026-17-10 |

Observation that shaped the DSL: modern engine ADs almost never state serial ranges in the AD body. Applicability usually depends on part numbers, service-bulletin tables or manufacture dates, so those go into `conditionsNote` and the match is `unknown` until a human confirms.
