import type { CancelCause } from './cancel-log.ts';
import type { WorkflowRun } from './org-status.ts';
import { activeStatuses } from './placement.ts';
import { protectMainCheck } from './main-check-protection.ts';
import { orgName } from './settings.ts';

type RunKey = Pick<
  WorkflowRun,
  | 'id'
  | 'repo'
  | 'workflowId'
  | 'workflow'
  | 'branch'
  | 'event'
  | 'headRepo'
  | 'status'
  | 'headSha'
  | 'pullRequests'
  | 'conclusion'
  | 'jobs'
>;
// Only branch-head events establish a newer revision: a late workflow_run callback
// can belong to an older SHA despite its newer run ID.
const branchAdvanceEvents = new Set(['push', 'workflow_dispatch', 'pull_request', 'pull_request_target']);
function groupOf(run: RunKey, crossWorkflow = false): string {
  // All workflows of a source branch are superseded by its newest commit;
  // forks with identical branch names never cancel one another.
  const source =
    run.headRepo ??
    run.pullRequests.find((pr) => pr.headRepo)?.headRepo ??
    (run.event.startsWith('pull_request') ? `unknown-pr:${run.id}` : `${orgName}/${run.repo}`);
  return JSON.stringify([run.repo, source, run.branch, ...(crossWorkflow ? [] : [run.workflowId])]);
}

/** Every active run of an older commit is stopped when its source branch advances. */
export function replacementRuns<T extends RunKey>(runs: T[]): { run: T; replacement: T }[] {
  return replaced(runs, (run) => activeStatuses.has(run.status) && !protectMainCheck(run), true);
}

const githubCancelWindowMs = 5 * 60_000;

/** Runs GitHub's concurrency stopped: they ended as cancelled soon after a newer commit started the same build. */
export function cancelledByGitHub<T extends RunKey & Pick<WorkflowRun, 'createdAt' | 'updatedAt'>>(
  runs: T[],
): { run: T; replacement: T }[] {
  return replaced(runs, (run) => run.status === 'completed' && run.conclusion === 'cancelled').filter(
    ({ run, replacement }) => {
      const wait = Date.parse(run.updatedAt) - Date.parse(replacement.createdAt);
      return wait >= 0 && wait <= githubCancelWindowMs;
    },
  );
}

function replaced<T extends RunKey>(
  runs: T[],
  stopped: (run: T) => boolean,
  crossWorkflow = false,
): { run: T; replacement: T }[] {
  const newest = new Map<string, T>();
  for (const run of runs) {
    if (!run.headSha || !branchAdvanceEvents.has(run.event) || run.conclusion === 'skipped') continue;
    const key = groupOf(run, crossWorkflow);
    if ((newest.get(key)?.id ?? 0) < run.id) newest.set(key, run);
  }
  return runs.flatMap((run) => {
    const replacement = newest.get(groupOf(run, crossWorkflow));
    return stopped(run) &&
      run.headSha &&
      replacement &&
      (replacement.id > run.id || (crossWorkflow && run.event === 'workflow_run')) &&
      replacement.headSha !== run.headSha
      ? [{ run, replacement }]
      : [];
  });
}

export { failedCheckReleases } from './failed-check-releases.ts';

/** The cancels GitHub refused, by run id: how often, and when the next try is due. */
export type RefusedCancels = Map<number, { failures: number; retryAt: number }>;

const retryBaseMs = 10_000;
const retryMaxMs = 5 * 60_000;

/** A refused cancel waits 20 s, 40 s, 80 s and so on up to 5 min. One run got 2204 tries in 6 hours at 10 s each. */
export function noteRefusedCancel(refused: RefusedCancels, runId: number, now: number): void {
  const failures = (refused.get(runId)?.failures ?? 0) + 1;
  refused.set(runId, { failures, retryAt: now + Math.min(retryBaseMs * 2 ** failures, retryMaxMs) });
}

/** True when the run has no refused cancel, or its wait is over. */
export function cancelIsDue(refused: RefusedCancels, runId: number, now: number): boolean {
  return now >= (refused.get(runId)?.retryAt ?? 0);
}

export function cancelCause(kind: CancelCause['kind'], run: WorkflowRun): CancelCause {
  return { kind, runId: run.id, url: run.url, sha: run.headSha, branch: run.branch, pullRequests: run.pullRequests };
}
