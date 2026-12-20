/** The extraction queue: importAd pushes a rule id; the consumer (src/extract/consumer.ts) extracts it. */
import { Queue } from '@forge/events';

export type ExtractEvent = { ruleId: string; attempt: number };
/** TEMPORARY: eval extraction (src/eval/trigger.ts); input and result live in the settings table. */
export type EvalEvent = { kind: 'eval'; evalId: string; attempt: number };
const queue = new Queue({ key: 'extract-queue' });

export async function enqueueExtraction(ruleId: string, attempt = 0, delayInSeconds = 0): Promise<void> {
  await queue.push({ body: { ruleId, attempt }, ...(delayInSeconds ? { delayInSeconds } : {}) });
}

export async function enqueueEval(evalId: string, attempt = 0, delayInSeconds = 0): Promise<void> {
  await queue.push({ body: { kind: 'eval', evalId, attempt }, ...(delayInSeconds ? { delayInSeconds } : {}) });
}
