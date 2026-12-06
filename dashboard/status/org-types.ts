import type { StepCount } from './progress.ts';
import type { Release } from './releases.ts';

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
  /** The source repository; distinguishes fork PRs from same-name branches. */
  headRepo?: string;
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
  pullRequests: { number: number; url: string; headRepo?: string }[];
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
  /** True only when a publication/deployment step actually succeeded. */
  publicationSucceeded?: boolean;
};

export type MyPullRequest = {
  repo: string;
  number: number;
  title: string;
  url: string;
  updatedAt: string;
  headBranch?: string;
  headRepo?: string;
};

export type OrgStatus =
  | {
      ok: true;
      runners: OrgRunner[] | null;
      runnersError: string | null;
      runs: WorkflowRun[];
      releases: Release[];
      releasesError?: string | null;
      pullRequests?: MyPullRequest[];
      pullRequestsError?: string | null;
    }
  | { ok: false; error: string };
