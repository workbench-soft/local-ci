export { checkWorkflow, releaseWorkflow } from './workflow-names.ts';
export { repairablePath, repairBranch } from './repair-path-policy.ts';
export { verifiedChecks, recoveryCandidates } from './check-policy.ts';
export type { CheckResult, Candidate } from './recovery-types.ts';
export { releaseCandidates, safeReleaseFailure } from './release-policy.ts';
export { followupAllowed, verificationRetryAllowed } from './repair-verification-policy.ts';
export { rebuildMissingReleaseCache, retryPlayMediaUpload } from './release-retry-policy.ts';

import type { Recovery } from './repair-kinds.ts';
export type { Recovery, RepairKind } from './repair-kinds.ts';
export { isRepairKind } from './repair-kinds.ts';

export function classifyFailure(log: string, step: string | null, conclusion: string | null): Recovery {
  const clean = log
    .replace(new RegExp(String.fromCharCode(27) + '\\[[0-9;]*m', 'g'), '')
    .replace(/^\d{4}-\d{2}-\d{2}T\S+Z /gm, '');
  if (
    /Format issues found in above \d+ files?|Formatting issues found|oxfmt.*(?:not formatted|format:check).*failed/i.test(
      clean,
    )
  )
    return 'oxfmt';
  if (/Would reformat:|would be reformatted/i.test(clean)) return 'ruff-format';
  if (/ruff check/i.test(clean) && /Found \d+ errors?[\s\S]*fixable/i.test(clean)) return 'ruff-lint';
  if (/oxlint/i.test(clean) && /(?:Found [1-9]\d* warnings?|Found \d+ warnings? and [1-9]\d* errors?)/i.test(clean))
    return 'oxlint';
  if (/markdownlint/i.test(clean) && /\bMD\d{3}\b/.test(clean)) return 'markdownlint';
  if (/cargo fmt|rustfmt/i.test(clean) && /Diff in /.test(clean)) return 'rustfmt';
  if (/ktlint/i.test(clean) && /(?:ktlint\w* FAILED|\.kt:\d+:\d+:|formatting violation)/i.test(clean)) return 'ktlint';
  if (/shfmt/i.test(clean) && /^diff -[a-z]+ /m.test(clean)) return 'shfmt';
  if (/Checks of [a-f0-9]{7,40}:\s*missing|no (?:matching |exact[- ]SHA )?Checks run/i.test(clean))
    return 'missing-checks';
  // A timeout alone can be a deadlock, not a transient problem. Retry only a recognized transport or runner error.
  if (
    conclusion === 'startup_failure' ||
    /ECONNRESET|ETIMEDOUT|EAI_AGAIN|Could not resolve host|connection (?:reset|timed out)|runner (?:lost|disconnected)|lost communication with the runner|HTTP (?:502|503|504)\b|remote end hung up unexpectedly/i.test(
      clean,
    )
  )
    return 'retry';
  if (!step && conclusion === 'timed_out') return 'retry';
  return 'investigate';
}
