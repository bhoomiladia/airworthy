import { useState, useSyncExternalStore } from "react";
import type { Capabilities, TaskSyncResult } from "../../../shared/contract";

// Only keep keys returned by Jira for this iframe. No guessed issue numbers.
const keys = new Map<string, string>();
const listeners = new Set<() => void>();
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
export function rememberTasks(result: TaskSyncResult) {
  for (const task of result.created) keys.set(task.obligationId, task.issueKey);
  listeners.forEach((listener) => listener());
}
export function rememberCapabilities(c: Capabilities) {
  // TODO(backend) Return all existing task keys, including previously synced issues.
  if (
    "complianceTaskKeys" in c &&
    c.complianceTaskKeys &&
    typeof c.complianceTaskKeys === "object"
  ) {
    for (const [id, key] of Object.entries(c.complianceTaskKeys))
      if (typeof key === "string") keys.set(id, key);
    listeners.forEach((listener) => listener());
  }
  if (c.lastDailyRun?.tasks) rememberTasks(c.lastDailyRun.tasks);
}
export function TaskLink({ id }: { id: string | null }) {
  const key = useSyncExternalStore(subscribe, () =>
    id ? keys.get(id) : undefined,
  );
  return key ? <IssueLink issueKey={key} /> : null;
}
export function IssueLink({ issueKey }: { issueKey: string }) {
  const [error, setError] = useState(false);
  return (
    <>
      <button
        type="button"
        className="link issue"
        aria-label={"Open Jira task " + issueKey}
        onClick={async () => {
          try {
            setError(false);
            const { router } = await import("@forge/bridge");
            await router.open({ target: "issue", issueKey });
          } catch {
            setError(true);
          }
        }}
      >
        {issueKey} ↗
      </button>
      {error && (
        <small role="alert">
          {" "}
          Unable to open Jira. Select the issue key to retry.
        </small>
      )}
    </>
  );
}
