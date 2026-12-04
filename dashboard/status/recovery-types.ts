export type CheckResult = { status: string; conclusion: string | null; head_sha: string; head_branch: string };

export type Candidate = {
  id: number;
  repo: string;
  workflow: string;
  workflowId: number;
  branch: string;
  headSha?: string;
  event: string;
  status: string;
  conclusion: string | null;
  createdAt: string;
  jobs?: { publicationSucceeded?: boolean }[];
};

export type ReleaseJob = {
  name?: string;
  conclusion: string | null;
  steps?: { name: string; conclusion: string | null }[];
};
