import type { callGitHub } from './github-api.ts';

/** A guarded merge is attempted as soon as a deterministic repair is ready. */
export type Repair = {
  repo: string;
  base: string;
  head?: string;
  pr?: number;
  mergeAttempted?: boolean;
  phase: string;
  mergedSha?: string;
  mergedAt?: number;
};
export type RepairMergeServices<State, R extends Repair> = {
  repoPath: (repo: string) => string;
  mainSha: (repo: string) => Promise<string>;
  block: (state: State, repair: R, reason: string) => Promise<void>;
  callGitHub: typeof callGitHub;
  save: (state: State) => Promise<void>;
  log: (message: string) => void;
  forgetOrgStatus: () => void;
};

export async function mergePreparedRepair<State, R extends Repair>(
  state: State,
  repair: R,
  services: RepairMergeServices<State, R>,
): Promise<void> {
  const { repoPath, mainSha, block, callGitHub, save, log, forgetOrgStatus } = services;
  const base = repoPath(repair.repo);
  const head = repair.head;
  if (!head || !repair.pr) return block(state, repair, 'Missing repair head or PR.');
  if ((await mainSha(repair.repo)) !== repair.base)
    return block(state, repair, 'Main changed before the repair merge attempt.');
  if (repair.mergeAttempted) return;
  repair.mergeAttempted = true;
  await save(state);
  const response = await callGitHub(
    base + '/pulls/' + repair.pr + '/merge',
    'PUT',
    {},
    {
      sha: head,
      merge_method: 'squash',
      commit_title: 'fix: automated CI repair [ci-heal]',
    },
  );
  const merged = (await response.json()) as { merged: boolean; sha: string };
  if (!merged.merged) return block(state, repair, 'GitHub did not accept the merge.');
  repair.phase = 'merged';
  repair.mergedSha = merged.sha;
  repair.mergedAt = Date.now();
  await save(state);
  log(repair.repo + ': merged corrective PR #' + repair.pr);
  forgetOrgStatus();
}
