import { callGitHub, getJson, githubStatus } from './github-api.ts';
import { forgetOrgStatus } from './org-status.ts';
import type { WorkflowRun } from './org-types.ts';
import { kindOfJob } from './runner-kind.ts';
import { orgName } from './settings.ts';

type PendingRuns = { rerun: Map<number, string>; restarted: Set<number> };
type Run = Pick<WorkflowRun, 'id' | 'repo' | 'status' | 'jobs'>;
const runPath = (repo: string, id: number) => `/repos/${orgName}/${repo}/actions/runs/${id}`;
const log = (words: string) => console.log(`${new Date().toISOString()} ${words}`);

export function pausedBlacksmithRuns<T extends Run>(runs: T[]): T[] {
  return runs.filter(
    (run) =>
      run.status !== 'completed' &&
      run.jobs.some((job) => job.status !== 'completed' && kindOfJob(job, new Set()) === 'blacksmith'),
  );
}

/** Do not retry paused-provider runs automatically: an old workflow may have fixed runner labels. */
export async function cancelPausedBlacksmith(store: PendingRuns, runs: WorkflowRun[]): Promise<void> {
  store.rerun.clear();
  const active = pausedBlacksmithRuns(runs);
  const failed: string[] = [];
  for (const run of active) {
    try {
      await callGitHub(`${runPath(run.repo, run.id)}/force-cancel`, 'POST');
      log(`Cancelled ${run.repo} run ${run.id}: Blacksmith paused.`);
    } catch (error) {
      if (githubStatus(error) !== 404 && githubStatus(error) !== 409) failed.push(`${run.repo}: ${String(error)}`);
    }
  }
  if (active.length) forgetOrgStatus();
  if (failed.length) throw new Error(`Could not stop all Blacksmith runs: ${failed.join('; ')}`);
}

/** A stuck run restarts once after the new routes are applied. */
export async function restartStuck(store: PendingRuns, stuck: { id: number; repo: string }[]): Promise<void> {
  for (const run of stuck) {
    if (store.rerun.has(run.id) || store.restarted.has(run.id)) continue;
    await callGitHub(`${runPath(run.repo, run.id)}/force-cancel`, 'POST');
    store.rerun.set(run.id, run.repo);
    log(`Cancelled ${run.repo} run ${run.id}, stuck on Blacksmith.`);
  }
  for (const [id, repo] of store.rerun) {
    const run = await getJson<{ status: string }>(runPath(repo, id));
    if (run.status !== 'completed') continue;
    await callGitHub(`${runPath(repo, id)}/rerun`, 'POST');
    store.rerun.delete(id);
    store.restarted.add(id);
    log(`Started ${repo} run ${id} again on the new route.`);
  }
  if (stuck.length) forgetOrgStatus();
}
