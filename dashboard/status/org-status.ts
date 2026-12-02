import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { type JobTiming, toJobTimings } from './durations.ts';
import { activeStatuses } from './placement.ts';
import { countSteps, type StepCount, typicalDuration } from './progress.ts';
import { type ApiRelease, type Release, releasesRepo, toRelease } from './releases.ts';
import { noteAnswer, quotaLow } from './github-budget.ts';
import { orgName } from './settings.ts';
import { checkWorkflow, releaseWorkflow } from './self-heal-policy.ts';

export type OrgRunner = {
  id: number;
  name: string;
  os: string;
  status: 'online' | 'offline';
  busy: boolean;
  labels: string[];
};

export type WorkflowRun = {
  id: number;
  repo: string;
  workflow: string;
  workflowId: number;
  title: string;
  branch: string;
  headSha?: string;
  event: string;
  status: string;
  conclusion: string | null;
  createdAt: string;
  /** When the latest attempt of the run started. */
  startedAt: string | null;
  updatedAt: string;
  /** Rolling median of the last 10 finished runs of this workflow, including queue time. */
  typicalMs?: number | null;
  url: string;
  /** The branch on GitHub. */
  branchUrl: string;
  /** The pull requests of the branch in the same repo. GitHub leaves out PRs from forks. */
  pullRequests: { number: number; url: string }[];
  /** Read only for runs that haven't finished or that failed. */
  jobs: RunJob[];
};

/** The first failed job of a run and its failed step. */
/** The failed job and step of a run. The url opens the log at the failed step when GitHub gave its number. */
export type RunFailure = { job: string; step: string | null; url: string };

/** A job of a run, with the runner that took it. A queued job has no runner yet. */
export type RunJob = {
  id: number;
  name: string;
  status: string;
  conclusion: string | null;
  runnerName: string | null;
  labels: string[];
  startedAt: string | null;
  completedAt: string | null;
  url: string;
  /** The first step that failed, for a failed job. */
  failedStep: string | null;
  /** The number of that step, for the #step:<n>:1 anchor of the job log. */
  failedStepNumber?: number | null;
  /** The step a cancelled job stopped in. */
  stoppedStep?: string | null;
  steps: StepCount;
  /** How long this job takes, from the 10 latest finished runs of its workflow. Set only on running jobs. */
  typicalMs: number | null;
};

export type OrgStatus =
  | {
      ok: true;
      runners: OrgRunner[] | null;
      runnersError: string | null;
      runs: WorkflowRun[];
      releases: Release[];
      releasesError?: string | null;
    }
  | { ok: false; error: string };

const execFileAsync = promisify(execFile);
const cacheTtlMs = 20_000;
// With no tab open only the sweep and the router read, and a minute is soon enough for them.
const idleTtlMs = 60_000;
const lowQuotaTtlMs = 120_000;
const viewerMs = 120_000;

/** How long a status lasts: 20 s while a tab watches, 60 s with none, 2 minutes while the quota runs low. */
export function statusTtl(now: number, viewedAt: number | undefined): number {
  if (quotaLow(now)) return lowQuotaTtlMs;
  return viewedAt !== undefined && now - viewedAt < viewerMs ? cacheTtlMs : idleTtlMs;
}
const runsPerRepo = 5;
// One call reads 30 runs as cheaply as 5, and an unfinished run sits among the recent ones.
const runsRead = 30;
const queuedJobsTtlMs = 60_000;

// An expired status still shows while the next load runs, up to this long past its time.
const staleMaxMs = 120_000;

type Store = {
  cached: { at: number; status: Promise<OrgStatus> } | null;
  refreshing: Promise<OrgStatus> | null;
  etagged: Map<string, { etag: string; body: string }>;
  queuedJobs: Map<number, { at: number; updatedAt: string; jobs: Promise<RunJob[]> }>;
  finishedJobs: Map<number, { attempt: number; jobs: Promise<RunJob[]> }>;
  /** When a tab last asked for the status. */
  viewedAt?: number;
  /** Last successful release response; GitHub errors must not erase the inventory. */
  lastReleases?: Release[];
};

// Next bundles this module once for the page and once for the sweep. One store on globalThis
// lets both share the loads, and a cancel by the sweep drops the status the page shows.
// Tests delete it to start empty.
const store: Store = ((globalThis as Record<symbol, Store | undefined>)[Symbol.for('local-ci.org-status')] ??= {
  cached: null,
  refreshing: null,
  etagged: new Map(),
  queuedJobs: new Map(),
  finishedJobs: new Map(),
});
let ghToken: string | null = null;

/**
 * The org's runners and the latest runs of its repos, kept for statusTtl so open tabs and the sweep share one set of calls.
 * A tab passes viewer: true, which keeps the 20 s pace for 2 minutes.
 * After that the kept status still answers at once while a new load runs in the background.
 */
export function fetchOrgStatus({ viewer = false } = {}): Promise<OrgStatus> {
  const now = Date.now();
  if (viewer) store.viewedAt = now;
  const ttl = statusTtl(now, store.viewedAt);
  const kept = store.cached;
  const age = kept ? now - kept.at : Number.POSITIVE_INFINITY;
  if (kept && age < ttl) return kept.status;
  if (kept && age < ttl + staleMaxMs) {
    refreshOrgStatus();
    return kept.status;
  }
  // The promise goes in the cache before it settles, so requests that arrive meanwhile wait for the same load.
  // A background refresh still running would land older data over it, so it is dropped.
  const status = loadOrgStatus();
  store.cached = { at: Date.now(), status };
  store.refreshing = null;
  return status;
}

function refreshOrgStatus(): void {
  if (store.refreshing) return;
  const status = loadOrgStatus();
  store.refreshing = status;
  void status.then(() => {
    // A forget meanwhile dropped this load, since a run changed after it began.
    if (store.refreshing !== status) return;
    store.cached = { at: Date.now(), status };
    store.refreshing = null;
  });
}

/** Drops the cached status, so the next render reads GitHub after a run changed. */
export function forgetOrgStatus(): void {
  store.cached = null;
  store.refreshing = null;
}

/** A GitHub Actions rerun reuses its run ID but creates new job attempts. */
export function forgetRunJobs(runId: number): void {
  store.finishedJobs.delete(runId);
  store.queuedJobs.delete(runId);
}

async function loadOrgStatus(): Promise<OrgStatus> {
  try {
    const [runners, runs, releases] = await Promise.allSettled([listRunners(), listLatestRuns(), listReleases()]);
    if (runs.status === 'rejected') throw runs.reason;
    // A release API failure must not silently replace a previously valid inventory with zero apps.
    const found = releases.status === 'fulfilled' ? releases.value : (store.lastReleases ?? []);
    if (releases.status === 'fulfilled') store.lastReleases = found;
    const releasesError = releases.status === 'rejected' ? String(releases.reason?.message ?? releases.reason) : null;
    // Runners need admin:org. Without it the runs still show.
    if (runners.status === 'rejected') {
      return {
        ok: true,
        runners: null,
        runnersError: String(runners.reason?.message ?? runners.reason),
        runs: runs.value,
        releases: found,
        releasesError,
      };
    }
    return { ok: true, runners: runners.value, runnersError: null, runs: runs.value, releases: found, releasesError };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}

type ApiRunner = Omit<OrgRunner, 'labels'> & { labels: { name: string }[] };

type ApiRun = {
  workflow_id: number;
  id: number;
  name: string;
  display_title: string;
  head_branch: string;
  head_sha?: string;
  event: string;
  status: string;
  conclusion: string | null;
  created_at: string;
  run_started_at?: string;
  /** A rerun keeps the run id and counts up from 1. */
  run_attempt?: number;
  updated_at: string;
  html_url: string;
  pull_requests?: { number: number }[];
};

type ApiJob = {
  id: number;
  name: string;
  status: string;
  conclusion: string | null;
  runner_name: string | null;
  labels: string[];
  started_at: string | null;
  completed_at: string | null;
  html_url: string;
  steps?: {
    name: string;
    number?: number;
    status: string;
    conclusion: string | null;
    started_at?: string | null;
    completed_at?: string | null;
  }[];
};

async function listRunners(): Promise<OrgRunner[]> {
  const { runners } = await getJson<{ runners: ApiRunner[] }>(`/orgs/${orgName}/actions/runners?per_page=100`);
  return runners.map(({ id, name, os, status, busy, labels }) => ({
    id,
    name,
    os,
    status,
    busy,
    labels: labels.map((label) => label.name),
  }));
}

async function listLatestRuns(): Promise<WorkflowRun[]> {
  const repos: { full_name: string; archived: boolean }[] = [];
  for (let page = 1; ; page++) {
    const batch = await getJson<{ full_name: string; archived: boolean }[]>(
      `/orgs/${orgName}/repos?per_page=100&sort=pushed&page=${page}`,
    );
    repos.push(...batch);
    if (batch.length < 100) break;
  }
  const perRepo = await Promise.allSettled(
    repos.filter((repo) => !repo.archived).map((repo) => listRepoRuns(repo.full_name)),
  );
  // One repo that GitHub refuses, say with Actions turned off, drops out alone.
  return perRepo.flatMap((result) => (result.status === 'fulfilled' ? result.value : []));
}

/**
 * The latest runs of a repo, plus every unfinished run among the runs read.
 * A busy repo queues newer runs on top of the one that builds, so the latest 5 alone hide it.
 */
export function pickRuns<
  T extends Pick<ApiRun, 'status'> &
    Partial<Pick<ApiRun, 'head_sha' | 'workflow_id' | 'head_branch' | 'event' | 'name' | 'conclusion'>>,
>(runs: T[]): T[] {
  const key = (run: T) =>
    run.workflow_id && run.head_branch && run.event
      ? JSON.stringify([run.workflow_id, run.head_branch, run.event])
      : null;
  const active = runs.filter((run) => activeStatuses.has(run.status));
  const activeShas = new Set(active.map((run) => run.head_sha).filter(Boolean));
  const activeKeys = new Set(active.map(key).filter(Boolean));
  const newest = new Map<string, T>();
  const recovery = new Map<number, T>();
  for (const run of runs) {
    if (
      run.head_branch === 'main' &&
      run.workflow_id &&
      run.name &&
      (checkWorkflow(run.name) || releaseWorkflow(run.name)) &&
      !(run.event === 'workflow_run' && run.conclusion === 'skipped')
    ) {
      if (!recovery.has(run.workflow_id)) recovery.set(run.workflow_id, run);
    }
    const group = key(run);
    if (group && activeKeys.has(group) && !newest.has(group)) newest.set(group, run);
  }
  return runs.filter(
    (run, index) =>
      index < runsPerRepo ||
      (run.workflow_id && recovery.get(run.workflow_id) === run) ||
      activeStatuses.has(run.status) ||
      (run.head_sha && activeShas.has(run.head_sha)) ||
      (key(run) && newest.get(key(run)!) === run),
  );
}

async function listRepoRuns(fullName: string): Promise<WorkflowRun[]> {
  const { workflow_runs } = await getJson<{ workflow_runs: ApiRun[] }>(
    `/repos/${fullName}/actions/runs?per_page=${runsRead}`,
  );
  const repo = fullName.split('/')[1];
  const runs = await Promise.all(
    pickRuns(workflow_runs).map(async (run) => ({
      id: run.id,
      repo,
      workflow: run.name,
      workflowId: run.workflow_id,
      title: run.display_title,
      branch: run.head_branch,
      headSha: run.head_sha,
      event: run.event,
      status: run.status,
      conclusion: run.conclusion,
      createdAt: run.created_at,
      startedAt: run.run_started_at ?? null,
      updatedAt: run.updated_at,
      url: run.html_url,
      branchUrl: `https://github.com/${fullName}/tree/${run.head_branch.split('/').map(encodeURIComponent).join('/')}`,
      pullRequests: (run.pull_requests ?? []).map(({ number }) => ({
        number,
        url: `https://github.com/${fullName}/pull/${number}`,
      })),
      // Every run needs its jobs, since only they tell which machine built it. A finished run's jobs read once.
      jobs: activeStatuses.has(run.status)
        ? await activeRunJobs(fullName, run)
        : await finishedRunJobs(fullName, run.id, run.run_attempt),
    })),
  );
  await addTypicalTimes(fullName, runs);
  return runs;
}

/** The 10 latest finished runs supply estimates for the workflow and each running job.
 * Completed-but-unsuccessful runs are right-censored by typicalDuration, never counted as fast success.
 * This is the same history request the live-jobs sliding window already makes, not a second tracker.
 */
async function addTypicalTimes(fullName: string, runs: WorkflowRun[]): Promise<void> {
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
      for (const run of related)
        for (const job of run.jobs.filter((item) => item.status === 'in_progress'))
          job.typicalMs = typicalDuration(job.name, jobs);
    }),
  );
}

type PreviousRun = {
  id: number;
  run_attempt?: number;
  conclusion: string | null;
  created_at: string;
  updated_at: string;
};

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

// A queue of 20 runs would cost 20 calls a load. GitHub bumps updated_at when a job of the run starts.
const queuedJobs = store.queuedJobs;

async function activeRunJobs(fullName: string, run: ApiRun): Promise<RunJob[]> {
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

// A finished attempt never changes, so its jobs are read once. The oldest entry goes past 400 runs.
// A rerun on GitHub keeps the run id, so the jobs of an earlier attempt are read again:
// they would show a failed job on Checks that passed since, and the sweep would cancel the release.
const finishedJobs = store.finishedJobs;

function finishedRunJobs(fullName: string, runId: number, attempt = 1): Promise<RunJob[]> {
  const kept = finishedJobs.get(runId);
  if (kept?.attempt === attempt) return kept.jobs;
  const jobs = listRunJobs(fullName, runId);
  const entry = { attempt, jobs };
  finishedJobs.delete(runId);
  finishedJobs.set(runId, entry);
  // A failed call gives no jobs, so the next load tries again.
  void jobs.then((list) => list.length || (finishedJobs.get(runId) === entry && finishedJobs.delete(runId)));
  if (finishedJobs.size > 400) finishedJobs.delete(finishedJobs.keys().next().value as number);
  return jobs;
}

const failedConclusions = new Set(['failure', 'timed_out', 'startup_failure']);

/** The first failed job of a failed run, so the table can say where it broke. */
export function failureOf(run: Pick<WorkflowRun, 'conclusion' | 'jobs'>): RunFailure | null {
  if (!failedConclusions.has(run.conclusion ?? '')) return null;
  const job = run.jobs.find((item) => failedConclusions.has(item.conclusion ?? ''));
  if (!job) return null;
  const anchor = job.failedStepNumber ? `#step:${job.failedStepNumber}:1` : '';
  return { job: job.name, step: job.failedStep, url: `${job.url}${anchor}` };
}

// GitHub pages results at 100; keep older apps visible as the organisation grows.
async function listReleases(): Promise<Release[]> {
  const releases: Release[] = [];
  for (let page = 1; ; page++) {
    // The full media type adds body_html, the notes as GitHub renders and cleans them.
    const batch = await getJson<ApiRelease[]>(
      `/repos/${releasesRepo}/releases?per_page=100&page=${page}`,
      'application/vnd.github.full+json',
    );
    if (!Array.isArray(batch)) throw new Error('GitHub returned an invalid releases list.');
    releases.push(...batch.map(toRelease));
    if (batch.length < 100) break;
  }
  return releases;
}

// Only the jobs tell which runner builds a run, and which step failed. A failed call leaves the run without them.
async function listRunJobs(fullName: string, runId: number): Promise<RunJob[]> {
  try {
    const { jobs } = await getJson<{ jobs: ApiJob[] }>(`/repos/${fullName}/actions/runs/${runId}/jobs?per_page=100`);
    return jobs.map((job) => ({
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
    }));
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

/** A GET through callGitHub, so it shares the ETag of every other read of the same path. */
export async function getJson<T>(path: string, accept?: string): Promise<T> {
  return JSON.parse(await (await callGitHub(path, 'GET', accept ? { Accept: accept } : {})).text()) as T;
}

// A load every 20 s costs over 5000 calls an hour, the GitHub limit. A 304 answer to If-None-Match costs none.
// The run history and the Blacksmith count read here too, so the store keeps more than one load's answers.
const etagged = store.etagged;
const etaggedMax = 1500;
// A bigger answer is read again in full rather than kept.
const etaggedBodyMax = 2_000_000;

function keepAnswer(key: string, etag: string, body: string): void {
  etagged.delete(key);
  if (body.length > etaggedBodyMax) return;
  etagged.set(key, { etag, body });
  if (etagged.size > etaggedMax) etagged.delete(etagged.keys().next().value as string);
}

// Node waits 5 min for a stalled answer, and the sweep and the page would wait with it.
const githubTimeoutMs = 20_000;

/** The HTTP status of an error from callGitHub, or null for any other error. */
export function githubStatus(error: unknown): number | null {
  const status = (error as { githubStatus?: unknown } | null)?.githubStatus;
  return typeof status === 'number' ? status : null;
}

/** One GitHub API call with the page's token. A status outside 2xx and 304 throws with the path in the message. */
export async function callGitHub(
  path: string,
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE' = 'GET',
  extra: Record<string, string> = {},
  body?: unknown,
): Promise<Response> {
  // Every GET sends the ETag of its last answer, so an unchanged answer costs no quota.
  const key = method === 'GET' ? `${extra.Accept ?? ''} ${path}` : null;
  const kept = key ? etagged.get(key) : undefined;
  const response = await fetch(`https://api.github.com${path}`, {
    method,
    ...(body !== undefined && { body: JSON.stringify(body) }),
    headers: {
      Authorization: `Bearer ${await resolveToken()}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      ...(kept && { 'If-None-Match': kept.etag }),
      ...extra,
    },
    cache: 'no-store',
    signal: AbortSignal.timeout(githubTimeoutMs),
  });
  noteAnswer(path, response);
  if (key && kept && response.status === 304) {
    keepAnswer(key, kept.etag, kept.body);
    return new Response(kept.body, { status: 200, headers: response.headers });
  }
  const etag = response.headers.get('etag');
  if (key && etag && response.ok) {
    const text = await response.text();
    keepAnswer(key, etag, text);
    return new Response(text, { status: response.status, headers: response.headers });
  }
  if (!response.ok && response.status !== 304) {
    // A plain property, so the check works across the bundle copies of this module.
    throw Object.assign(new Error(`GitHub answered ${response.status} to ${method} ${path}.${githubHint(response)}`), {
      githubStatus: response.status,
    });
  }
  return response;
}

// What a person can do about the two answers that stop the whole page.
function githubHint(response: Response): string {
  if (response.status === 401) return ' The token was refused. Run gh auth login, then dashboard\\install.ps1.';
  const reset = Number(response.headers.get('x-ratelimit-reset'));
  if (
    (response.status === 403 || response.status === 429) &&
    response.headers.get('x-ratelimit-remaining') === '0' &&
    reset
  ) {
    return ` The rate limit is used up until ${new Date(reset * 1000).toLocaleTimeString()}.`;
  }
  return '';
}

// The boot task can't reach the gh login, so install.ps1 leaves GITHUB_TOKEN in .env.local.
async function resolveToken(): Promise<string> {
  if (process.env.GITHUB_TOKEN) return process.env.GITHUB_TOKEN;
  if (!ghToken) ghToken = (await execFileAsync('gh', ['auth', 'token'])).stdout.trim();
  return ghToken;
}
