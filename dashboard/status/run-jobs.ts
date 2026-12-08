import type { RunJob } from './org-types.ts';
import type { ApiJob, ApiRun } from './org-api-types.ts';
import { orgStore } from './org-state.ts';
import { getJson } from './github-api.ts';
import { type JobTiming, toJobTimings } from './durations.ts';
import { toRunJob } from './job-data.ts';
import { orgName } from './settings.ts';

const queuedJobsTtlMs = 60_000;
// One load reads the jobs of hundreds of finished runs. A cap of 400 dropped runs the next load still needed,
// so each reload read them again: 3832 jobs calls in 10 minutes on 2026-12-08.
const finishedJobsKept = 2000;

/** A GitHub Actions rerun reuses its run ID but creates new job attempts. */
export function forgetRunJobs(runId: number): void {
  const store = orgStore();
  store.finishedJobs.delete(runId);
  store.queuedJobs.delete(runId);
}

export async function activeRunJobs(fullName: string, run: ApiRun): Promise<RunJob[]> {
  const queuedJobs = orgStore().queuedJobs;
  if (run.status !== 'queued') {
    queuedJobs.delete(run.id);
    return listRunJobs(fullName, run.id);
  }
  const kept = queuedJobs.get(run.id);
  // A queued run can hold a job that builds already, and its steps move on each load.
  if (kept && kept.updatedAt === run.updated_at && Date.now() - kept.at < queuedJobsTtlMs) {
    const jobs = await kept.jobs;
    // A failed call gave no jobs, so it gets another try.
    if (jobs.length && !jobs.some((job) => job.status === 'in_progress')) return jobs;
  }
  const jobs = listRunJobs(fullName, run.id);
  queuedJobs.set(run.id, { at: Date.now(), updatedAt: run.updated_at, jobs });
  for (const [id, entry] of queuedJobs) if (Date.now() - entry.at >= queuedJobsTtlMs) queuedJobs.delete(id);
  return jobs;
}

export function finishedRunJobs(fullName: string, runId: number, attempt = 1): Promise<RunJob[]> {
  const finishedJobs = orgStore().finishedJobs;
  const kept = finishedJobs.get(runId);
  // A run in use moves to the end, so the cap drops the runs no load asked for the longest.
  const entry = kept?.attempt === attempt ? kept : { attempt, jobs: listRunJobs(fullName, runId) };
  finishedJobs.delete(runId);
  finishedJobs.set(runId, entry);
  if (entry === kept) return kept.jobs;
  // A failed call gives no jobs, so the next load tries again.
  void entry.jobs.then((list) => list.length || (finishedJobs.get(runId) === entry && finishedJobs.delete(runId)));
  while (finishedJobs.size > finishedJobsKept) finishedJobs.delete(finishedJobs.keys().next().value as number);
  return entry.jobs;
}

// Only the jobs tell which runner builds a run, and which step failed. A failed call leaves the run without them.
async function listRunJobs(fullName: string, runId: number): Promise<RunJob[]> {
  try {
    const { jobs } = await getJson<{ jobs: ApiJob[] }>(`/repos/${fullName}/actions/runs/${runId}/jobs?per_page=100`);
    return jobs.map(toRunJob);
  } catch {
    return [];
  }
}

/** The jobs of 1 run with the time of each step, for the breakdown row. It shares the ETag of the jobs call above. */
export async function readJobTimings(repo: string, runId: number): Promise<JobTiming[]> {
  const { jobs } = await getJson<{ jobs: ApiJob[] }>(
    `/repos/${orgName}/${repo}/actions/runs/${runId}/jobs?per_page=100`,
  );
  return toJobTimings(jobs, Date.now());
}
