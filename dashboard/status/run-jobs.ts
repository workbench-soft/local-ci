import type { RunJob } from './org-types.ts';
import type { ApiJob, ApiRun } from './org-api-types.ts';
import { orgStore } from './org-state.ts';
import { getJson } from './github-api.ts';
import { type JobTiming, toJobTimings } from './durations.ts';
import { toRunJob } from './job-data.ts';
import { orgName } from './settings.ts';

// An unfinished run's jobs change only with the run, whose updated_at moves then. After the 21:23 reset on 2026-12-08,
// a 1 minute limit and a retry of each empty list read the queued runs on every load: 3990 jobs calls in 10 minutes.
const queuedJobsTtlMs = 10 * 60_000;
const buildingJobsTtlMs = 60_000;
// One load reads the jobs of hundreds of finished runs. A cap of 400 dropped runs the next load still needed,
// so each reload read them again: 3832 jobs calls in 10 minutes on 2026-12-08.
const finishedJobsKept = 2000;

/** A GitHub Actions rerun reuses its run ID but creates new job attempts. */
export function forgetRunJobs(runId: number): void {
  const store = orgStore();
  store.finishedJobs.delete(runId);
  store.queuedJobs.delete(runId);
}

/** The jobs of an unfinished run, read again when the run changes, or after a minute while a job builds. */
export async function activeRunJobs(fullName: string, run: ApiRun): Promise<RunJob[]> {
  const queuedJobs = orgStore().queuedJobs;
  const kept = queuedJobs.get(run.id);
  if (kept && kept.updatedAt === run.updated_at && Date.now() - kept.at < queuedJobsTtlMs) {
    const jobs = await kept.jobs;
    const current = queuedJobs.get(run.id);
    if (current !== kept && current?.updatedAt === run.updated_at) return current.jobs;
    // A building job's steps move without a change to the run. Read each load, they took 2077 calls in 10 min.
    const building = jobs.some((job) => job.status === 'in_progress');
    // A run with no jobs yet keeps its empty list; a failed call dropped its entry and reads again.
    if (current === kept && (!building || Date.now() - kept.at < buildingJobsTtlMs)) return jobs;
  }
  const entry = { at: Date.now(), updatedAt: run.updated_at, jobs: Promise.resolve<RunJob[]>([]) };
  entry.jobs = listRunJobs(fullName, run.id, () => queuedJobs.get(run.id) === entry && queuedJobs.delete(run.id));
  queuedJobs.set(run.id, entry);
  for (const [id, old] of queuedJobs) if (Date.now() - old.at >= queuedJobsTtlMs) queuedJobs.delete(id);
  return entry.jobs;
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
async function listRunJobs(fullName: string, runId: number, failed?: () => void): Promise<RunJob[]> {
  try {
    const { jobs } = await getJson<{ jobs: ApiJob[] }>(`/repos/${fullName}/actions/runs/${runId}/jobs?per_page=100`);
    return jobs.map(toRunJob);
  } catch {
    failed?.();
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
