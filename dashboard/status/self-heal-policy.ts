/** Pure, conservative recovery decisions. No log text is ever executed as a command. */
export type RepairKind =
  | 'oxfmt'
  | 'ruff-format'
  | 'ruff-lint'
  | 'oxlint'
  | 'markdownlint'
  | 'rustfmt'
  | 'ktlint'
  | 'shfmt';
export type Recovery = RepairKind | 'retry' | 'missing-checks' | 'investigate';

export function checkWorkflow(name: string): boolean {
  return /^(checks|lint|(?:desktop|shuttrix|webos|android|ios) (?:checks|verification)|picture and video integration)$/i.test(
    name,
  );
}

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

export const isRepairKind = (kind: Recovery): kind is RepairKind =>
  kind !== 'retry' && kind !== 'missing-checks' && kind !== 'investigate';

/** Never let an automatic source repair edit permissions, workflows, dependencies, or instructions. */
export function repairablePath(path: string, ai = false): boolean {
  if (
    !path ||
    path.includes('\\') ||
    path.split('/').some((part) => !part || part === '..' || part.startsWith('.')) ||
    /(?:^|\/)(?:AGENTS|CLAUDE|GEMINI|CODEOWNERS|SECURITY|LICENSE)(?:\.|$)/i.test(path) ||
    /(?:^|\/)(?:package|tsconfig[^/]*|app\.config|vite\.config|next\.config|eslint[^/]*|oxlint[^/]*|oxfmt[^/]*|pyproject|Cargo|mise|build\.gradle|settings\.gradle|gradle\.properties)(?:\.|$)/i.test(
      path,
    ) ||
    /(?:lock(?:file)?|\.lock)(?:\.|$)/i.test(path)
  )
    return false;
  if (
    ai &&
    /(?:^|\/)(?:tests?|__tests__|specs?|fixtures?|docs?|scripts?|config)(?:\/|$)|(?:\.test|\.spec|_test)(?:\.|$)|(?:^|\/)test_/i.test(
      path,
    )
  )
    return false;
  return (
    ai
      ? /\.(?:[cm]?[jt]sx?|py|kt|rs|java|swift)$/i
      : /\.(?:[cm]?[jt]sx?|py|kt|kts|rs|java|swift|css|scss|html|md|json|yaml|yml|sh)$/i
  ).test(path);
}

export function repairBranch(sha: string): string {
  if (!/^[a-f0-9]{40}$/.test(sha)) throw new Error('Invalid base revision');
  return 'ci-heal/' + sha;
}

export type CheckResult = { status: string; conclusion: string | null; head_sha: string; head_branch: string };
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
};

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

export function releaseWorkflow(name: string): boolean {
  return /^(?:release(?: apk| play bundle| publish)?|(?:shuttrix|desktop|webos) release|deploy web|deploy site|deploy|site)(?: [a-f0-9]{40})?$/i.test(
    name,
  );
}

/** Release recovery is limited to known application pipelines, never the store-wide scheduler. */
export function releaseCandidates<T extends Candidate>(runs: T[], now: number): T[] {
  const latest = new Map<string, T>();
  for (const run of runs) {
    if (run.branch !== 'main' || !/^[a-f0-9]{40}$/.test(run.headSha ?? '')) continue;
    if (!releaseWorkflow(run.workflow)) continue;
    // A workflow_run that did nothing must not hide a failed artifact-producing run.
    if (run.event === 'workflow_run' && run.conclusion === 'skipped') continue;
    const target = run.workflow.match(/ ([a-f0-9]{40})$/i)?.[1];
    if (target && target.toLowerCase() !== run.headSha) continue;
    const key = run.repo + ':' + run.workflowId;
    const old = latest.get(key);
    if (!old || run.createdAt > old.createdAt || (run.createdAt === old.createdAt && run.id > old.id))
      latest.set(key, run);
  }
  return [...latest.values()].filter(
    (run) =>
      run.status === 'completed' &&
      ['failure', 'timed_out', 'startup_failure'].includes(run.conclusion ?? '') &&
      now - Date.parse(run.createdAt) < 48 * 60 * 60_000,
  );
}

type ReleaseJob = { name?: string; conclusion: string | null; steps?: { name: string; conclusion: string | null }[] };

/** A retry must fail before any possibly irreversible step, with explicit pre-publication evidence. */
export function safeReleaseFailure(jobs: ReleaseJob[]): 'gate' | 'infrastructure' | null {
  const failed = jobs.filter((job) => ['failure', 'timed_out', 'startup_failure'].includes(job.conclusion ?? ''));
  if (!failed.length) return null;
  const kinds = failed.map((job) => {
    const steps = job.steps ?? [];
    if (!steps.length) return job.conclusion === 'startup_failure' ? 'infrastructure' : null;
    const first = steps.findIndex((step) => step.conclusion === 'failure' || step.conclusion === 'timed_out');
    if (first < 0) return null;
    const sideEffect = /publish|deploy|upload|submit|send|production|git tag|create release/i;
    if (steps.slice(0, first + 1).some((step) => sideEffect.test(step.name) && step.conclusion !== 'skipped'))
      return null;
    const name = steps[first].name;
    if (/check.*checks|wait.*checks|release gate/i.test(name)) return 'gate';
    if (/checkout|mise|setup|install|restore|download|compile|assemble|build|bundle/i.test(name))
      return 'infrastructure';
    return null;
  });
  if (kinds.every((kind) => kind === 'gate')) return 'gate';
  if (kinds.every((kind) => kind === 'infrastructure')) return 'infrastructure';
  return null;
}

/** A deterministic follow-up is allowed only on our exact recorded branch, with bounded passes. */
export function followupAllowed(
  repair: { kind?: string; passes?: number; base: string; head?: string },
  currentMain: string,
  currentHead: string,
  kind: Recovery,
): kind is RepairKind {
  return (
    (repair.kind !== 'ai' || ['oxfmt', 'ruff-format', 'markdownlint', 'rustfmt', 'ktlint', 'shfmt'].includes(kind)) &&
    (repair.passes ?? 1) < 3 &&
    repair.base === currentMain &&
    repair.head === currentHead &&
    isRepairKind(kind)
  );
}

export function verificationRetryAllowed(conclusion: string | null, attempt: number, kind: Recovery): boolean {
  return ['failure', 'timed_out', 'startup_failure'].includes(conclusion ?? '') && attempt === 1 && kind === 'retry';
}

/** A whole-run retry preserves its original inputs, and is safe only when no publication could have happened. */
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
