import type { ReleaseJob } from './recovery-types.ts';

export function rebuildMissingReleaseCache(event: string, jobs: ReleaseJob[], log: string): boolean {
  if (!['push', 'workflow_dispatch'].includes(event)) return false;
  if (
    !/Failed to restore cache entry\. Exiting as fail-on-cache-miss is set\. Input key: release-\d+(?:-(?:apk|aab))?/i.test(
      log,
    )
  )
    return false;
  const failures = jobs.filter((job) => ['failure', 'timed_out', 'startup_failure'].includes(job.conclusion ?? ''));
  if (failures.length !== 1 || failures[0].name !== 'publish') return false;
  const first = failures[0].steps?.find((step) => step.conclusion === 'failure');
  if (!first || !/^Run actions\/cache\/restore@/i.test(first.name)) return false;
  if (jobs.some((job) => !/^(?:build(?: \((?:APK|Play bundle)\))?|publish|affected|due|cancel)$/i.test(job.name ?? '')))
    return false;
  if (
    jobs.some((job) =>
      job.steps?.some(
        (step) =>
          /publish|deploy|upload|submit|send|git tag|tag the commit|create release/i.test(step.name) &&
          step.conclusion !== 'skipped',
      ),
    )
  )
    return false;
  return jobs.some(
    (job) =>
      /^build(?: |$)/i.test(job.name ?? '') &&
      job.conclusion === 'success' &&
      job.steps?.some(
        (step) => /^Build the signed (?:APK|Play bundle)$/i.test(step.name) && step.conclusion === 'success',
      ) &&
      job.steps.some((step) => /^Run actions\/cache\/save@/i.test(step.name) && step.conclusion === 'success'),
  );
}

/** Retry only a proven interrupted media upload in an uncommitted Play edit, never a commit request. */
export function retryPlayMediaUpload(event: string, jobs: ReleaseJob[], log: string): boolean {
  if (event !== 'workflow_dispatch') return false;
  const failed = jobs.filter((job) => ['failure', 'timed_out', 'startup_failure'].includes(job.conclusion ?? ''));
  if (failed.length !== 1 || failed[0].name !== 'publish') return false;
  const step = failed[0].steps?.find((item) => item.conclusion === 'failure' || item.conclusion === 'timed_out');
  if (step?.name !== 'Send the bundle to Google Play' || step.conclusion !== 'failure') return false;
  if (
    jobs.some((job) =>
      job.steps?.some(
        (item) =>
          /publish|deploy|upload|submit|send|git tag|tag the commit|create release/i.test(item.name) &&
          item.conclusion !== 'skipped' &&
          item !== step,
      ),
    )
  )
    return false;
  const uploads = log.match(/^Uploading [^\r\n]+\.aab\s*$/gm) ?? [];
  if (uploads.length !== 1 || !/Validating tracks:/i.test(log)) return false;
  if (/\b(?:committing|committed|updating|updated) (?:the )?(?:edit|track|changes)|release successfully/i.test(log))
    return false;
  return /^##\[error\]request to https:\/\/androidpublisher\.googleapis\.com\/upload\/androidpublisher\/v3\/applications\/[\w.]+\/edits\/\d+\/bundles\?uploadType=media failed, reason: (?:socket hang up|read ECONNRESET|connect ETIMEDOUT)\s*$/m.test(
    log,
  );
}
