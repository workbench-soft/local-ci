import type { RunFailure, RunJob, WorkflowRun } from './org-types.ts';
import type { ApiJob } from './org-api-types.ts';
import { countSteps } from './progress.ts';
import { publicationSucceeded } from './release-evidence.ts';

const failedConclusions = new Set(['failure', 'timed_out', 'startup_failure']);

/** The first failed job of a failed run, so the table can say where it broke. */
export function failureOf(run: Pick<WorkflowRun, 'conclusion' | 'jobs'>): RunFailure | null {
  if (!failedConclusions.has(run.conclusion ?? '')) return null;
  const job = run.jobs.find((item) => failedConclusions.has(item.conclusion ?? ''));
  if (!job) return null;
  const anchor = job.failedStepNumber ? `#step:${job.failedStepNumber}:1` : '';
  return { job: job.name, step: job.failedStep, url: `${job.url}${anchor}` };
}

export function toRunJob(job: ApiJob): RunJob {
  return {
    id: job.id,
    name: job.name,
    status: job.status,
    conclusion: job.conclusion,
    runnerName: job.runner_name || null,
    labels: job.labels,
    startedAt: job.started_at,
    completedAt: job.completed_at,
    url: job.html_url,
    failedStep: job.steps?.find((step) => failedConclusions.has(step.conclusion ?? ''))?.name ?? null,
    failedStepNumber: job.steps?.find((step) => failedConclusions.has(step.conclusion ?? ''))?.number ?? null,
    stoppedStep:
      job.steps?.find(
        (step) =>
          step.conclusion === 'cancelled' ||
          (step.status !== 'completed' && step.status !== 'queued' && step.status !== 'pending'),
      )?.name ?? null,
    steps: countSteps(job.steps),
    typicalMs: null,
    publicationSucceeded: publicationSucceeded(job),
  };
}
