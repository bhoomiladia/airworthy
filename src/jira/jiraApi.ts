/**
 * Jira REST calls made as the app (asApp): task creation runs from the daily trigger and the queue, with no user.
 * The app needs "Create issues" in the compliance project; in company-managed projects apps get it through the
 * atlassian-addons-project-access role by default.
 */
import api, { route } from '@forge/api';
import type { TaskSyncResult } from '../../shared/contract';
import { claimTask, listTaskClaims, releaseTask, setTaskIssueKey } from '../db/repo';
import { loadCtx } from '../service/context';
import { syncTasks, type JiraTaskApi } from './tasks';

async function jiraError(res: { status: number; text(): Promise<string> }): Promise<string> {
  let detail = '';
  try {
    const body = JSON.parse(await res.text()) as { errorMessages?: string[]; errors?: Record<string, string> };
    detail = [...(body.errorMessages ?? []), ...Object.entries(body.errors ?? {}).map(([k, v]) => `${k}: ${v}`)].join('; ');
  } catch {
    /* not JSON */
  }
  return `Jira returned HTTP ${res.status}${detail ? ` (${detail})` : ''}`;
}

type IssueTypeMeta = { id: string; name: string; subtask?: boolean };

export const asAppJira: JiraTaskApi = {
  async createMeta(projectKey) {
    const res = await api.asApp().requestJira(route`/rest/api/3/issue/createmeta/${projectKey}/issuetypes?maxResults=100`);
    if (res.status === 404 || res.status === 403) throw new Error(`project ${projectKey} was not found, or the app may not create issues in it`);
    if (!res.ok) throw new Error(await jiraError(res));
    const body = (await res.json()) as { issueTypes?: IssueTypeMeta[]; values?: IssueTypeMeta[] };
    const types = (body.issueTypes ?? body.values ?? []).filter((t) => !t.subtask);
    const type = types.find((t) => t.name.toLowerCase() === 'task') ?? types[0];
    if (!type) throw new Error(`project ${projectKey} has no issue type the app can create`);
    const fr = await api.asApp().requestJira(route`/rest/api/3/issue/createmeta/${projectKey}/issuetypes/${type.id}?maxResults=200`);
    if (!fr.ok) throw new Error(await jiraError(fr));
    const fb = (await fr.json()) as { fields?: { fieldId: string }[]; values?: { fieldId: string }[]; results?: { fieldId: string }[] };
    const fields = new Set((fb.fields ?? fb.values ?? fb.results ?? []).map((f) => f.fieldId));
    return { issueTypeId: type.id, issueTypeName: type.name, fields };
  },

  async createIssue(fields) {
    const res = await api.asApp().requestJira(route`/rest/api/3/issue`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ fields }),
    });
    if (!res.ok) throw new Error(await jiraError(res));
    return ((await res.json()) as { key: string }).key;
  },
};

/** Load the fleet and create any missing compliance tasks, stopping after budgetMs. */
export async function runTaskSync(budgetMs: number): Promise<TaskSyncResult> {
  const [ctx, claims] = await Promise.all([loadCtx(), listTaskClaims()]);
  return syncTasks(ctx, claims, asAppJira, { claim: claimTask, setKey: setTaskIssueKey, release: releaseTask }, { budgetMs });
}
