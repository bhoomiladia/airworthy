/** Jira compliance tasks on demand (they are also created after approveRule and by the daily trigger). */
import { enqueueTaskSync } from '../extract/queue';
import { runTaskSync } from '../jira/jiraApi';
import type { Handlers } from './types';

/** Resolvers have 25 s: create what fits in 15 s, then let the queue finish the rest. */
const RESOLVER_BUDGET_MS = 15_000;

export const taskHandlers: Handlers<'syncComplianceTasks'> = {
  async syncComplianceTasks() {
    const r = await runTaskSync(RESOLVER_BUDGET_MS);
    if (r.remaining > 0 && !r.skippedReason) await enqueueTaskSync();
    return r;
  },
};
