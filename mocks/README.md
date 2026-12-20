# mocks/

Real resolver responses captured from the seeded dev site (`one-atlas-e4o9r`), never hand-written.
One file per resolver: `{ "<scenario>": { payload, response, capturedAt } }`.

To refresh: Apps → Airworthy → **Capture mocks**, save the output as `capture.json`, then run
`npx tsx scripts/split-mocks.ts capture.json`. Dates and generated ids change with each capture.
