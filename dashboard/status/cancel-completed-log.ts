import { readCancels, recordCancel } from './cancel-log.ts';
import type { WorkflowRun } from './org-status.ts';
import { cancelCause, cancelledByGitHub, failedCheckReleases } from './superseded.ts';

/** Retain why main was blocked and why GitHub stopped a superseded workflow. */
export async function recordCompletedCancels(runs: WorkflowRun[]): Promise<void> {
  const blocked = failedCheckReleases(runs, true);
  if (blocked.length) {
    const recorded = await readCancels();
    await Promise.all(
      blocked
        .filter(({ run }) => !recorded.has(run.id))
        .map(({ run, replacement }) =>
          recordCancel(run.repo, run.id, 'Matching checks failed; publication was blocked', {
            cause: cancelCause('checks-failed', replacement),
            outcome: 'blocked',
          }),
        ),
    );
  }
  // GitHub cancels through concurrency without a word to the page, so the sweep writes the cause after the fact.
  const byGitHub = cancelledByGitHub(runs);
  if (byGitHub.length) {
    const recorded = await readCancels();
    await Promise.all(
      byGitHub
        .filter(({ run }) => !recorded.has(run.id))
        .map(({ run, replacement }) =>
          recordCancel(run.repo, run.id, 'A newer commit started the same build, and GitHub cancelled it', {
            cause: cancelCause('superseded', replacement),
            outcome: 'accepted',
          }),
        ),
    );
  }
}
