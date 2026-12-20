/**
 * Splits the dev console's "Capture mocks" output into mocks/<resolver>.json, merging with what is already there.
 *   npx tsx scripts/split-mocks.ts capture.json
 * Each file: { "<scenario key>": { payload, response, capturedAt } }. Responses are real, from the seeded dev site.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

type Call = { resolver: string; payload: unknown; response?: unknown; threw?: string };
const input = JSON.parse(readFileSync(process.argv[2]!, 'utf8')) as { capturedAt: string; calls: Record<string, Call> };
const byResolver = new Map<string, Record<string, unknown>>();
for (const [key, c] of Object.entries(input.calls)) {
  if (c.threw) { console.warn(`skipped ${key}: ${c.threw}`); continue; }
  const file = join('mocks', `${c.resolver}.json`);
  const current = byResolver.get(c.resolver) ?? (existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {});
  current[key] = { payload: c.payload, response: c.response, capturedAt: input.capturedAt };
  byResolver.set(c.resolver, current);
}
for (const [resolver, data] of byResolver) {
  writeFileSync(join('mocks', `${resolver}.json`), JSON.stringify(data, null, 2) + '\n');
  console.log(`mocks/${resolver}.json: ${Object.keys(data).join(', ')}`);
}
