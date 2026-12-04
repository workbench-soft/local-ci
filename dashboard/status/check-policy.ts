import type { Candidate, CheckResult } from './recovery-types.ts';
import { checkWorkflow } from './workflow-names.ts';

export function verifiedChecks(results: (CheckResult | undefined)[], sha: string, branch: string): boolean {
  return (
    results.length > 0 &&
    results.every(
      (run) =>
        run?.head_sha === sha &&
        run.head_branch === branch &&
        run.status === 'completed' &&
        run.conclusion === 'success',
    )
  );
}

/** Only the latest main run of each workflow can be repaired. Old PRs and manual stops are never restarted. */
export function recoveryCandidates<T extends Candidate>(runs: T[], now: number): T[] {
  const latest = new Map<string, T>();
  for (const run of runs) {
    if (run.branch !== 'main' || !/^[a-f0-9]{40}$/.test(run.headSha ?? '')) continue;
    const key = run.repo + ':' + run.workflowId;
    const old = latest.get(key);
    if (!old || run.createdAt > old.createdAt || (run.createdAt === old.createdAt && run.id > old.id))
      latest.set(key, run);
  }
  return [...latest.values()].filter(
    (run) =>
      checkWorkflow(run.workflow) &&
      run.status === 'completed' &&
      ['failure', 'timed_out', 'startup_failure'].includes(run.conclusion ?? '') &&
      now - Date.parse(run.createdAt) < 48 * 60 * 60_000,
  );
}
