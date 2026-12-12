import type { WorkflowRun } from './org-types.ts';
import type { PreviousRun } from './org-api-types.ts';
import { getJson } from './github-api.ts';
import { activeStatuses } from './placement.ts';
import { typicalDuration } from './progress.ts';
import { finishedRunJobs } from './run-jobs.ts';

/** The 10 latest finished runs supply estimates for the workflow and each running job.
 * Completed-but-unsuccessful runs are right-censored by typicalDuration, never counted as fast success.
 * This is the same history request the live-jobs sliding window already makes, not a second tracker.
 */
export async function addTypicalTimes(fullName: string, runs: WorkflowRun[]): Promise<void> {
  const active = runs.filter((run) => activeStatuses.has(run.status) && run.workflowId > 0);
  if (!active.length) return;
  const workflowIds = new Set(active.map((run) => run.workflowId));
  await Promise.all(
    [...workflowIds].map(async (workflowId) => {
      const past = await latestFinishedRuns(fullName, workflowId);
      const related = active.filter((run) => run.workflowId === workflowId);
      const historicalRuns = past.map((run) => ({
        name: related[0].workflow,
        conclusion: run.conclusion,
        startedAt: run.created_at,
        completedAt: run.updated_at,
      }));
      const typicalMs = typicalDuration(related[0].workflow, historicalRuns);
      for (const run of related) run.typicalMs = typicalMs;

      // Queued workflows have no running jobs yet; avoid fetching ten job lists for them.
      if (!related.some((run) => run.jobs.some((job) => job.status === 'in_progress'))) return;
      const jobs = (await Promise.all(past.map((run) => finishedRunJobs(fullName, run.id, run.run_attempt)))).flat();
      const durationByName = new Map<string, number | null>();
      for (const run of related) {
        for (const job of run.jobs) {
          if (job.status !== 'in_progress') continue;
          let duration = durationByName.get(job.name);
          if (duration === undefined) {
            duration = typicalDuration(job.name, jobs);
            durationByName.set(job.name, duration);
          }
          job.typicalMs = duration;
        }
      }
    }),
  );
}

// The latest runs of a busy repo are often all queued, so the finished ones come from a call of their own.
async function latestFinishedRuns(fullName: string, workflowId: number): Promise<PreviousRun[]> {
  try {
    const { workflow_runs } = await getJson<{ workflow_runs: PreviousRun[] }>(
      `/repos/${fullName}/actions/workflows/${workflowId}/runs?status=completed&per_page=10`,
    );
    return workflow_runs;
  } catch {
    return [];
  }
}
