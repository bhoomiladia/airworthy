/** Forge handlers for the workflow validator and the daily trigger, wired to the real Jira, database and queue. */
import api, { route } from '@forge/api';
import { getSetting, loadSnapshot, putSetting } from '../db/repo';
import { searchAds } from '../fedreg/client';
import { fedRegFetch } from '../fedreg/forgeFetch';
import { runTaskSync } from '../jira/jiraApi';
import { validateTransition, type ValidatorEvent, type ValidatorResult } from '../jira/validator';
import { dispatchForLabels } from '../resolvers/dispatch';
import { ruleHandlers } from '../resolvers/rules';
import { today } from '../service/clock';
import { DAILY_RUN_KEY, DAILY_STATE_KEY, runDaily, type DailyState } from './daily';

export async function validatorHandler(event: ValidatorEvent): Promise<ValidatorResult> {
  const r = await validateTransition(event, {
    async readLabels(issueKey) {
      const res = await api.asApp().requestJira(route`/rest/api/3/issue/${issueKey}?fields=labels`);
      if (!res.ok) throw new Error(`Jira returned HTTP ${res.status}`);
      return ((await res.json()) as { fields?: { labels?: string[] } }).fields?.labels ?? [];
    },
    verdict: dispatchForLabels,
  });
  console.log(`validator ${event.issue?.key ?? '?'}: ${r.result ? 'pass' : 'block'}`);
  return r;
}

export async function dailyHandler(): Promise<void> {
  const summary = await runDaily({
    today: today(),
    async makes() {
      const s = await loadSnapshot();
      return [...new Set(s.components.map((c) => c.make.trim()).filter(Boolean))].sort();
    },
    async importedNumbers() {
      const s = await loadSnapshot();
      return new Set(s.docs.map((d) => d.frDocumentNumber).filter((x): x is string => Boolean(x)));
    },
    search: (make) => searchAds(fedRegFetch, make, 50),
    async importFr(frDocumentNumber) {
      await ruleHandlers.importAd({ frDocumentNumber }, { accountId: null });
    },
    syncTasks: () => runTaskSync(600_000),
    getState: () => getSetting<DailyState>(DAILY_STATE_KEY),
    async putState(state, summary) {
      await putSetting(DAILY_STATE_KEY, state);
      await putSetting(DAILY_RUN_KEY, summary);
    },
  });
  console.log(`daily: makes ${summary.makes.length}, imported ${summary.imported.length}, deferred ${summary.deferred}, tasks created ${summary.tasks?.created.length ?? 0}, errors ${summary.errors.length}`);
}
