// Test-only comparison oracle: the previous linear lookup implementation.
import type { WorkflowRun } from './org-status.ts';
import { activeStatuses } from './placement.ts';

const failedConclusions = new Set(['failure', 'timed_out', 'startup_failure']);
const isFailed = (conclusion: string | null) => failedConclusions.has(conclusion ?? '');
// Repos whose release workflow runs its checks as a job of its own.
const integratedChecks: Record<string, { workflow: string; job: RegExp }> = {
  consdr: { workflow: 'Deploy', job: /^checks$/ },
  'guitar-upscale': { workflow: 'CI', job: /^checks$/ },
  spotthecam: { workflow: 'Deploy', job: /^check \/ / },
  'workbench-soft.github.io': { workflow: 'Pages', job: /^checks$/ },
};
// The checks workflow a release follows, by repo and workflow, then by repo. Checks for the rest.
const checksOfRelease: Record<string, string> = {
  'memories/Desktop release': 'Desktop checks',
  'memories/Shuttrix release': 'Shuttrix checks',
};
const checksOfRepo: Record<string, string> = {
  'agent-skills': 'check',
  'agent-skills-private': 'check',
  ci: 'Lint',
  'gh-review-notify': 'shellcheck',
  'git-aliases': 'lint',
};

/** Failed Checks stop only releases building that repo, branch and commit. */
export function linearFailedCheckReleases(
  runs: WorkflowRun[],
  blocked = false,
): { run: WorkflowRun; replacement: WorkflowRun }[] {
  const newest = new Map<string, WorkflowRun>();
  for (const run of runs) {
    if (!run.headSha) continue;
    const key = JSON.stringify([run.repo, run.workflow, run.branch, run.headSha]);
    if ((newest.get(key)?.id ?? 0) < run.id) newest.set(key, run);
  }
  const checks = [...newest.values()].filter(
    (run) =>
      /checks?$|^lint$|^shellcheck$/i.test(run.workflow) &&
      run.headSha &&
      (isFailed(run.conclusion) || run.jobs.some((job) => isFailed(job.conclusion))),
  );
  return runs.flatMap((run) => {
    const stoppedAtGuard =
      run.status === 'completed' &&
      run.conclusion === 'failure' &&
      run.jobs.some((job) => /^Wait for matching checks before publication$/i.test(job.failedStep ?? ''));
    const integrated = integratedChecks[run.repo];
    if (integrated?.workflow === run.workflow && (blocked ? stoppedAtGuard : activeStatuses.has(run.status))) {
      const job = run.jobs.find((item) => integrated.job.test(item.name) && isFailed(item.conclusion));
      if (job && run.headSha) return [{ run, replacement: { ...run, url: job.url } }];
    }
    if (
      !(blocked ? stoppedAtGuard : activeStatuses.has(run.status)) ||
      !run.headSha ||
      !/release|deploy/i.test(run.workflow)
    )
      return [];
    const checkName = checksOfRelease[`${run.repo}/${run.workflow}`] ?? checksOfRepo[run.repo] ?? 'Checks';
    const replacement = checks.find(
      (check) =>
        check.workflow === checkName &&
        check.repo === run.repo &&
        check.branch === run.branch &&
        check.headSha === run.headSha,
    );
    return replacement ? [{ run, replacement }] : [];
  });
}
