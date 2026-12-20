# mocks/

Real resolver responses captured from the seeded dev site (`one-atlas-e4o9r`), never hand-written.
One file per resolver: `{ "<scenario>": { payload, response, capturedAt } }`.

To refresh (dev only, needs the temporary eval trigger; see HANDOFF.md §8):
`set -a; . $HOME/.airworthy-eval.env; set +a; npm run mocks:capture`, then
`npx tsx scripts/split-mocks.ts <printed path>`. The capture resets and reseeds the demo data.
Not recaptured by the script (kept from the dev-console capture): `listProjects` (needs a user context) and
`importAd` (would spend LLM quota). Dates and generated ids change with each capture.
