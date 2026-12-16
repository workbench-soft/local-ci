import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { quotaLow } from './github-budget.ts';
import { callGitHub, fetchOrgStatus, forgetOrgStatus, forgetRunJobs, type WorkflowRun } from './org-status.ts';
import { orgName } from './settings.ts';
import { attentionFor, noticeIssue, type AiProbe, type RecoveryNotice } from './self-heal-notice.ts';
import {
  coverageOf,
  healingStatePath,
  rememberHealingEvent,
  type Coverage,
  type HealingEvent,
} from './self-heal-view.ts';
import { formatRevision, probeAiRepair, type FileEdit } from './self-heal-format.ts';
import {
  failedRequirements,
  mergeRequirements,
  missingValidation,
  substantiveValidation,
  type ValidationJob,
  type ValidationRequirement,
} from './self-heal-validation.ts';
import {
  checkWorkflow,
  classifyFailure,
  isRepairKind,
  followupAllowed,
  mergeAfterPreparation,
  verificationRetryAllowed,
  recoveryCandidates,
  releaseCandidates,
  rebuildMissingReleaseCache,
  retryPlayMediaUpload,
  safeReleaseFailure,
  repairBranch,
  verifiedChecks,
  type CheckResult,
} from './self-heal-policy.ts';

type Workflow = { id: number; name: string; path: string; state: string; dispatch: boolean };
type Run = CheckResult & { id: number; workflow_id: number; run_attempt?: number; html_url: string; event?: string };
type Repair = {
  repo: string;
  base: string;
  branch: string;
  head?: string;
  pr?: number;
  checks: Workflow[];
  dispatched: number[];
  mainDispatched: number[];
  created: number;
  phase: 'preparing' | 'verifying' | 'blocked' | 'merged';
  mergedSha?: string;
  mergedAt?: number;
  mergeAttempted?: boolean;
  depth: number;
  kind?: Parameters<typeof formatRevision>[3];
  sourceWorkflow?: number;
  sourceRun?: number;
  requirements?: ValidationRequirement[];
  evidenceDispatch?: Record<string, { run: number; at: number }>;
  passes?: number;
  pendingHead?: string;
  reason?: string;
};
type State = {
  attempted: Record<string, number>;
  repairs: Repair[];
  heartbeat?: number;
  events?: HealingEvent[];
  coverage?: Coverage[];
  notices?: RecoveryNotice[];
  aiProbe?: AiProbe;
};
const minute = 60_000;
const log = (message: string) => console.log(new Date().toISOString() + ' Self-heal: ' + message);
const read = async <T>(path: string) => (await (await callGitHub(path)).json()) as T;
const post = async <T>(path: string, body: unknown) => (await (await callGitHub(path, 'POST', {}, body)).json()) as T;
const repoPath = (repo: string) => '/repos/' + orgName + '/' + repo;

async function loadState(): Promise<State> {
  try {
    const state = JSON.parse(await readFile(healingStatePath(), 'utf8')) as State;
    if (!state.attempted || !Array.isArray(state.repairs)) throw new Error('Invalid self-heal state');
    return state;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return { attempted: {}, repairs: [] };
    // A corrupt state must not forget which PRs or retries have already been attempted.
    throw error;
  }
}

async function save(state: State): Promise<void> {
  const path = healingStatePath();
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path + '.tmp', JSON.stringify(state));
  await rename(path + '.tmp', path);
}

async function reserve(state: State, key: string): Promise<boolean> {
  if (state.attempted[key]) return false;
  state.attempted[key] = Date.now();
  await save(state);
  return true;
}

async function record(
  state: State,
  run: Pick<WorkflowRun, 'repo' | 'id' | 'headSha'>,
  kind: HealingEvent['kind'],
  detail: string,
): Promise<void> {
  const previous = (state.events ?? []).find(
    (event) => event.repo === run.repo && event.runId === run.id && event.kind === kind,
  );
  if (previous?.detail === detail && previous.sha === (run.headSha ?? '')) return;
  state.events = rememberHealingEvent(state.events ?? [], {
    repo: run.repo,
    sha: run.headSha ?? '',
    runId: run.id,
    at: Date.now(),
    kind,
    detail,
  });
  await save(state);
}

async function mainSha(repo: string): Promise<string> {
  return (await read<{ object: { sha: string } }>(repoPath(repo) + '/git/ref/heads/main')).object.sha;
}

async function workflows(repo: string, sha: string): Promise<Workflow[]> {
  const base = repoPath(repo);
  const list = await read<{ workflows: Omit<Workflow, 'dispatch'>[] }>(base + '/actions/workflows?per_page=100');
  const checks: Workflow[] = [];
  for (const workflow of list.workflows) {
    if (workflow.state !== 'active' || !checkWorkflow(workflow.name)) continue;
    if (!/^\.github\/workflows\/[\w.-]+\.ya?ml$/.test(workflow.path)) continue;
    const file = await read<{ content: string }>(base + '/contents/' + workflow.path + '?ref=' + sha);
    const yaml = Buffer.from(file.content, 'base64').toString('utf8');
    // Only the repo's current trusted-main workflow is ever dispatched, never a release or deploy workflow.
    const dispatch = /^\s+workflow_dispatch\s*:/m.test(yaml);
    checks.push({ ...workflow, dispatch });
  }
  return checks;
}

async function latest(
  repo: string,
  workflow: number,
  sha: string,
  branch: string,
  release = false,
): Promise<Run | undefined> {
  const path = repoPath(repo) + '/actions/workflows/' + workflow + '/runs';
  const query = '?head_sha=' + sha + '&branch=' + encodeURIComponent(branch) + '&per_page=10';
  const runs = (await read<{ workflow_runs: Run[] }>(path + query)).workflow_runs;
  return runs.find(
    (run) =>
      run.head_sha === sha &&
      run.head_branch === branch &&
      !(release && run.event === 'workflow_run' && run.conclusion === 'skipped'),
  );
}

async function dispatch(repo: string, workflow: number, ref: string): Promise<void> {
  await callGitHub(repoPath(repo) + '/actions/workflows/' + workflow + '/dispatches', 'POST', {}, { ref });
  forgetOrgStatus();
}

async function validationJobs(repo: string, run: number, attempt?: number): Promise<ValidationJob[]> {
  const base = repoPath(repo) + '/actions/runs/' + run;
  const result: ValidationJob[] = [];
  for (let page = 1; page <= 10; page++) {
    const data = await read<{ jobs: ValidationJob[]; total_count: number }>(
      base + (attempt ? '/attempts/' + attempt : '') + '/jobs?per_page=100&page=' + page,
    );
    result.push(...data.jobs);
    if (result.length >= data.total_count) return result;
    if (!data.jobs.length) break;
  }
  throw new Error('Incomplete validation job evidence');
}

async function diagnostic(run: WorkflowRun): Promise<{ kind: ReturnType<typeof classifyFailure>; text: string }> {
  const failed = run.jobs.filter((job) => ['failure', 'timed_out', 'startup_failure'].includes(job.conclusion ?? ''));
  let result: ReturnType<typeof classifyFailure> = classifyFailure('', null, run.conclusion);
  const collected: string[] = [];
  for (const job of failed) {
    let text = '';
    try {
      const response = await callGitHub(repoPath(run.repo) + '/actions/jobs/' + job.id + '/logs');
      text = (await response.text()).slice(-150_000).replace(/^\S+Z /gm, '');
    } catch {
      // The runner may have disappeared before it could upload a log.
    }
    const next = classifyFailure(text, job.failedStep, job.conclusion);
    collected.push(text);
    if (isRepairKind(next)) return { kind: next, text };
    if (next !== 'investigate') result = next;
  }
  return { kind: result, text: collected.join('\n') };
}

async function makeCommit(repair: Repair, edits: FileEdit[], parentSha = repair.base): Promise<string> {
  const base = repoPath(repair.repo);
  const parent = await read<{ tree: { sha: string } }>(base + '/git/commits/' + parentSha);
  const tree: { path: string; mode: string; type: string; sha: string }[] = [];
  for (const edit of edits) {
    const blob = await post<{ sha: string }>(base + '/git/blobs', { content: edit.content, encoding: 'base64' });
    tree.push({ path: edit.path, mode: edit.mode, type: 'blob', sha: blob.sha });
  }
  const result = await post<{ sha: string }>(base + '/git/trees', { base_tree: parent.tree.sha, tree });
  const commit = await post<{ sha: string }>(base + '/git/commits', {
    message: 'fix: automated CI repair [ci-heal]',
    tree: result.sha,
    parents: [parentSha],
  });
  if ((await mainSha(repair.repo)) !== repair.base) throw new Error('Main changed while preparing repair');
  if (parentSha === repair.base)
    await post(base + '/git/refs', { ref: 'refs/heads/' + repair.branch, sha: commit.sha });
  return commit.sha;
}

function aiEnabled(repo: string): boolean {
  return process.env.CI_HEAL_AI !== 'off' && !/^(?:ci|agent-skills(?:-private)?)$/.test(repo);
}

async function prepare(
  state: State,
  run: WorkflowRun,
  kind: Parameters<typeof formatRevision>[3],
  details: string,
): Promise<void> {
  const sha = run.headSha!;
  if (state.repairs.some((item) => item.repo === run.repo && item.base === sha)) return;
  const depth = 1 + (state.repairs.find((item) => item.repo === run.repo && item.mergedSha === sha)?.depth ?? 0);
  if (depth > 2) {
    if (await reserve(state, run.repo + ':limit:' + sha)) {
      await record(state, run, 'attention', 'Two successive automatic repairs exhausted.');
      log(run.repo + ': two successive automatic fixes exhausted');
    }
    return;
  }
  const checks = await workflows(run.repo, sha);
  if (!checks.some((workflow) => workflow.id === run.workflowId)) throw new Error('Failing check is not registered');
  const repair: Repair = {
    repo: run.repo,
    base: sha,
    branch: repairBranch(sha),
    checks,
    dispatched: [],
    mainDispatched: [],
    created: Date.now(),
    phase: 'preparing',
    depth,
    passes: 1,
    kind,
    sourceWorkflow: run.workflowId,
    sourceRun: run.id,
    requirements: await validationJobs(run.repo, run.id).then((jobs) => failedRequirements(run.workflowId, jobs)),
  };
  if (!repair.requirements?.length) throw new Error('Original failed validation job could not be identified');
  state.repairs.push(repair);
  await save(state);
  try {
    let edits: FileEdit[];
    try {
      edits = await formatRevision(orgName, run.repo, sha, kind, details);
      if (!edits.length) throw new Error('Pinned formatter produced no changes');
    } catch (error) {
      if (!['oxlint', 'ruff-lint'].includes(kind) || !aiEnabled(run.repo)) throw error;
      repair.kind = 'ai';
      edits = await formatRevision(orgName, run.repo, sha, 'ai', details);
      if (!edits.length) throw new Error('AI did not produce a source correction');
    }
    repair.head = await makeCommit(repair, edits);
    await save(state);
    const pr = await post<{ number: number }>(repoPath(run.repo) + '/pulls', {
      title: 'fix: automated ' + repair.kind + ' repair',
      head: repair.branch,
      base: 'main',
      body:
        'LocalCI self-healing repair for ' +
        run.url +
        '\n\n' +
        (repair.kind === 'ai'
          ? 'Bounded AI source correction. No test files changed. '
          : 'Pinned formatter or safe lint fix only. ') +
        'No workflow, dependency, or test gate changes. ' +
        'LocalCI will merge only after the registered checks succeed on this exact revision.',
    });
    repair.pr = pr.number;
    repair.phase = 'verifying';
    await save(state);
    if (mergeAfterPreparation(repair.kind!)) await mergePreparedRepair(state, repair);
    log(run.repo + ': opened corrective PR #' + pr.number + ' (' + edits.length + ' files)');
    forgetOrgStatus();
  } catch (error) {
    await block(state, repair, 'Could not prepare a supported repair. See the LocalCI log.');
    throw error;
  }
}

async function block(state: State, repair: Repair, reason: string): Promise<void> {
  repair.phase = 'blocked';
  repair.pendingHead = undefined;
  repair.reason = reason;
  await save(state);
  if (repair.sourceRun)
    await record(state, { repo: repair.repo, id: repair.sourceRun, headSha: repair.base }, 'attention', reason);
  log(repair.repo + ': repair blocked: ' + reason);
  if (repair.pr)
    await post(repoPath(repair.repo) + '/issues/' + repair.pr + '/comments', {
      body: 'Self-healing stopped: ' + reason,
    });
}

/** Diagnose only failed jobs of the exact verification attempt, not old main logs. */
async function verificationDiagnostic(repo: string, run: Run) {
  const { jobs } = await read<{
    jobs: { id: number; conclusion: string | null; steps?: { name: string; conclusion: string | null }[] }[];
  }>(repoPath(repo) + '/actions/runs/' + run.id + '/attempts/' + (run.run_attempt ?? 1) + '/jobs?per_page=100');
  let result = classifyFailure('', null, run.conclusion);
  let details = '';
  for (const job of jobs.filter((item) =>
    ['failure', 'timed_out', 'startup_failure'].includes(item.conclusion ?? ''),
  )) {
    const failedStep =
      job.steps?.find((step) => ['failure', 'timed_out'].includes(step.conclusion ?? ''))?.name ?? null;
    let logText = '';
    try {
      logText = (await (await callGitHub(repoPath(repo) + '/actions/jobs/' + job.id + '/logs')).text()).slice(-150_000);
    } catch {
      // A runner that vanished may have no log.
    }
    const kind = classifyFailure(logText, failedStep, job.conclusion);
    if (isRepairKind(kind)) return { kind, details: logText };
    if (kind !== 'investigate') {
      result = kind;
      details = logText;
    }
  }
  return { kind: result, details };
}

async function recoverVerification(state: State, repair: Repair, run: Run): Promise<void> {
  const head = repair.head!;
  if (!repair.requirements?.length && repair.sourceRun && repair.sourceWorkflow) {
    repair.requirements = failedRequirements(
      repair.sourceWorkflow,
      await validationJobs(repair.repo, repair.sourceRun),
    );
    await save(state);
  }
  if (!repair.requirements?.length)
    return block(state, repair, 'Original failed validation evidence is unavailable; review manually.');
  const diagnostic = await verificationDiagnostic(repair.repo, run);
  const additional = failedRequirements(run.workflow_id, await validationJobs(repair.repo, run.id, run.run_attempt));
  if (!additional.length) return block(state, repair, 'Failed verification job could not be identified.');
  repair.requirements = mergeRequirements(repair.requirements ?? [], additional);
  await save(state);
  if (verificationRetryAllowed(run.conclusion, run.run_attempt ?? 1, diagnostic.kind)) {
    const key = repair.repo + ':verify-retry:' + run.id + ':' + head;
    if (!(await reserve(state, key))) {
      if (Date.now() - state.attempted[key] > 15 * minute)
        await block(state, repair, 'Verification retry did not start.');
      return;
    }
    await callGitHub(repoPath(repair.repo) + '/actions/runs/' + run.id + '/rerun-failed-jobs', 'POST');
    forgetRunJobs(run.id);
    forgetOrgStatus();
    await record(
      state,
      { repo: repair.repo, id: run.id, headSha: head },
      'retry',
      'Retried transient repair verification failure.',
    );
    return;
  }
  if (!followupAllowed(repair, await mainSha(repair.repo), run.head_sha, diagnostic.kind))
    return block(state, repair, 'Verification did not pass: ' + run.html_url);
  const key = repair.repo + ':verify-fix:' + head;
  if (!(await reserve(state, key))) return block(state, repair, 'Previous follow-up preparation was interrupted.');
  try {
    const edits = await formatRevision(orgName, repair.repo, head, diagnostic.kind, diagnostic.details, repair.base);
    if (!edits.length) return block(state, repair, 'Follow-up formatter produced no changes.');
    const next = await makeCommit(repair, edits, head);
    // Persist the intended child before the non-force ref update. Restart reconciliation uses the recorded SHA.
    repair.pendingHead = next;
    repair.passes = (repair.passes ?? 1) + 1;
    await save(state);
    await callGitHub(
      repoPath(repair.repo) + '/git/refs/heads/' + repair.branch,
      'PATCH',
      {},
      { sha: next, force: false },
    );
    await advanceRepair(state, repair, next);
    log(repair.repo + ': applied follow-up ' + diagnostic.kind + ' fix to PR #' + repair.pr);
  } catch (error) {
    if (!repair.pendingHead) await block(state, repair, 'Follow-up repair could not be prepared.');
    throw error;
  }
}

async function advanceRepair(state: State, repair: Repair, next: string): Promise<void> {
  repair.head = next;
  repair.pendingHead = undefined;
  repair.dispatched = [];
  repair.evidenceDispatch = {};
  await save(state);
  forgetOrgStatus();
}

async function verify(state: State, repair: Repair): Promise<void> {
  const base = repoPath(repair.repo);
  let head = repair.head;
  if (!head || !repair.pr) return block(state, repair, 'Missing recorded repair PR or revision.');
  if (Date.now() - repair.created > 12 * 60 * minute) return block(state, repair, 'Verification exceeded 12 hours.');
  const pr = await read<{
    state: string;
    merged?: boolean;
    merge_commit_sha?: string;
    head: { sha: string; ref: string; repo: { full_name: string } };
    base: { ref: string };
  }>(base + '/pulls/' + repair.pr);
  if (
    repair.mergeAttempted &&
    pr.merged &&
    pr.head.sha === head &&
    pr.head.ref === repair.branch &&
    pr.base.ref === 'main' &&
    pr.head.repo.full_name === orgName + '/' + repair.repo &&
    /^[a-f0-9]{40}$/.test(pr.merge_commit_sha ?? '')
  ) {
    repair.phase = 'merged';
    repair.mergedSha = pr.merge_commit_sha;
    repair.mergedAt = Date.now();
    await save(state);
    forgetOrgStatus();
    return;
  }
  if ((await mainSha(repair.repo)) !== repair.base) {
    await block(state, repair, 'Main changed; do not merge a repair verified against an older base.');
    await callGitHub(base + '/pulls/' + repair.pr, 'PATCH', {}, { state: 'closed' });
    return;
  }
  if (repair.pendingHead) {
    if (
      pr.head.sha !== repair.pendingHead ||
      pr.state !== 'open' ||
      pr.head.ref !== repair.branch ||
      pr.base.ref !== 'main' ||
      pr.head.repo.full_name !== orgName + '/' + repair.repo
    )
      return block(state, repair, 'Interrupted follow-up did not reach its recorded branch head.');
    await advanceRepair(state, repair, repair.pendingHead);
    head = repair.head!;
  }
  if (
    pr.state !== 'open' ||
    pr.head.sha !== head ||
    pr.head.ref !== repair.branch ||
    pr.head.repo.full_name !== orgName + '/' + repair.repo ||
    pr.base.ref !== 'main'
  )
    return block(state, repair, 'Repair PR was changed or closed outside LocalCI.');
  const runs: (Run | undefined)[] = [];
  for (const workflow of repair.checks) {
    const run = await latest(repair.repo, workflow.id, head, repair.branch);
    runs.push(run);
    if (run?.status === 'completed' && run.conclusion !== 'success') return recoverVerification(state, repair, run);
    if (
      !run &&
      workflow.dispatch &&
      !repair.dispatched.includes(workflow.id) &&
      Date.now() - repair.created > 2 * minute
    ) {
      // Record before dispatch, so a restart or lost HTTP response does not duplicate the build.
      repair.dispatched.push(workflow.id);
      await save(state);
      await dispatch(repair.repo, workflow.id, repair.branch);
    }
  }
  if (mergeAfterPreparation(repair.kind ?? 'ai')) return mergePreparedRepair(state, repair);
  if (!verifiedChecks(runs, head, repair.branch)) return;
  // Migrate in-flight repairs from older releases using their original failing run.
  if (!repair.requirements?.length && repair.sourceRun && repair.sourceWorkflow) {
    repair.requirements = failedRequirements(
      repair.sourceWorkflow,
      await validationJobs(repair.repo, repair.sourceRun),
    );
    await save(state);
  }
  if (!repair.requirements?.length)
    return block(state, repair, 'Original failed validation evidence is unavailable; review manually.');
  const evidence = (repair.evidenceDispatch ??= {});
  let aiValidated = false;
  if (repair.requirements.some((item) => !repair.checks.some((workflow) => workflow.id === item.workflow)))
    return block(state, repair, 'An originally failing workflow is no longer registered.');
  for (const workflow of repair.checks) {
    const requirements = repair.requirements.filter((item) => item.workflow === workflow.id);
    if (!requirements.length && !(repair.kind === 'ai' && workflow.id === repair.sourceWorkflow)) continue;
    const run = runs[repair.checks.indexOf(workflow)]!;
    const jobs = await validationJobs(repair.repo, run.id);
    const missing = missingValidation(requirements, jobs);
    if (repair.kind === 'ai' && workflow.id === repair.sourceWorkflow) aiValidated = substantiveValidation(jobs);
    if (repair.kind === 'ai' && workflow.id === repair.sourceWorkflow && !aiValidated)
      missing.push('substantive test or build');
    if (!missing.length) continue;
    const requested = evidence[String(workflow.id)];
    if (!requested && workflow.dispatch) {
      evidence[String(workflow.id)] = { run: run.id, at: Date.now() };
      await save(state);
      await dispatch(repair.repo, workflow.id, repair.branch);
      log(repair.repo + ': dispatched ' + workflow.name + ' because original validation jobs were skipped');
      return;
    }
    if (requested && requested.run === run.id && Date.now() - requested.at < 15 * minute) return;
    return block(
      state,
      repair,
      'Validation did not execute the originally failing jobs or steps: ' + missing.join(', '),
    );
  }
  if (repair.kind === 'ai' && !aiValidated)
    return block(state, repair, 'AI repair did not run a substantive test or build step.');
  await mergePreparedRepair(state, repair);
}

/** SHA-guarded merge; GitHub still enforces required protections. */
async function mergePreparedRepair(state: State, repair: Repair): Promise<void> {
  const base = repoPath(repair.repo);
  const head = repair.head;
  if (!head || !repair.pr) return block(state, repair, 'Missing repair head or PR.');
  if ((await mainSha(repair.repo)) !== repair.base)
    return block(state, repair, 'Main changed before the repair merge attempt.');
  if (repair.mergeAttempted) return;
  repair.mergeAttempted = true;
  await save(state);
  const response = await callGitHub(base + '/pulls/' + repair.pr + '/merge', 'PUT', {}, {
    sha: head,
    merge_method: 'squash',
    commit_title: 'fix: automated CI repair [ci-heal]',
  });
  const merged = (await response.json()) as { merged: boolean; sha: string };
  if (!merged.merged) return block(state, repair, 'GitHub did not accept the merge.');
  repair.phase = 'merged';
  repair.mergedSha = merged.sha;
  repair.mergedAt = Date.now();
  await save(state);
  log(repair.repo + ': merged corrective PR #' + repair.pr);
  forgetOrgStatus();
}

async function ensureMainChecks(state: State, repair: Repair): Promise<void> {
  if (!repair.mergedSha || !repair.mergedAt || Date.now() - repair.mergedAt < 3 * minute) return;
  if ((await mainSha(repair.repo)) !== repair.mergedSha) return;
  for (const workflow of repair.checks) {
    if (!workflow.dispatch || repair.mainDispatched.includes(workflow.id)) continue;
    const existing = await latest(repair.repo, workflow.id, repair.mergedSha, 'main');
    repair.mainDispatched.push(workflow.id);
    await save(state);
    if (!existing) await dispatch(repair.repo, workflow.id, 'main');
  }
}

async function recover(state: State, run: WorkflowRun): Promise<void> {
  const sha = await mainSha(run.repo);
  if (sha !== run.headSha) {
    // A newer commit may be docs-only or have missed a push trigger. Never rerun the old commit.
    const check = (await workflows(run.repo, sha)).find((workflow) => workflow.id === run.workflowId);
    if (check?.dispatch && !(await latest(run.repo, check.id, sha, 'main'))) {
      const key = run.repo + ':missing:' + check.id + ':' + sha;
      if (await reserve(state, key)) {
        await dispatch(run.repo, check.id, 'main');
        await record(state, run, 'dispatch', 'Started missing validation for the current main revision.');
      }
    }
    return;
  }
  const current = await latest(run.repo, run.workflowId, sha, 'main');
  if (current?.id !== run.id || current.status !== 'completed' || current.conclusion === 'success') return;
  const key = run.repo + ':diagnose:' + run.id + ':' + sha + ':' + (current.run_attempt ?? 1);
  if (state.attempted[key]) return;
  const { kind, text } = await diagnostic(run);
  if (!(await reserve(state, key))) return;
  if (kind === 'retry' && (current.run_attempt ?? 1) < 2) {
    await callGitHub(repoPath(run.repo) + '/actions/runs/' + run.id + '/rerun-failed-jobs', 'POST');
    forgetRunJobs(run.id);
    forgetOrgStatus();
    await record(state, run, 'retry', 'Retried failed jobs after a transient failure.');
    log(run.repo + ': retried a transient failure in run ' + run.id);
    return;
  }
  if (isRepairKind(kind)) {
    await prepare(state, run, kind, text);
    return;
  }
  if (kind === 'investigate' && text && aiEnabled(run.repo)) {
    await prepare(state, run, 'ai', text);
    return;
  }
  await record(state, run, 'attention', 'No supported automatic repair remains.');
  log(run.repo + ': no supported automatic repair for ' + run.url + '; investigate rather than weaken CI');
}

async function recoverRelease(state: State, run: WorkflowRun): Promise<void> {
  const sha = await mainSha(run.repo);
  if (sha !== run.headSha) return;
  const current = await latest(run.repo, run.workflowId, sha, 'main', true);
  if (current?.id !== run.id || current.status !== 'completed' || current.conclusion === 'success') return;
  if ((current.run_attempt ?? 1) >= 2) {
    if (await reserve(state, run.repo + ':release-exhausted:' + run.id))
      await record(state, run, 'attention', 'Release retry exhausted.');
    return;
  }
  const key = run.repo + ':release-retry:' + run.id + ':' + sha;
  if (state.attempted[key]) return;
  const data = await read<{ jobs: Parameters<typeof safeReleaseFailure>[0] }>(
    repoPath(run.repo) + '/actions/runs/' + run.id + '/jobs?per_page=100',
  );
  const safe = safeReleaseFailure(data.jobs);
  let fullRetry = false;
  const playRetry = !safe && retryPlayMediaUpload(run.event, data.jobs, (await diagnostic(run)).text);
  if (!safe && !playRetry) {
    if (await reserve(state, key))
      await record(state, run, 'attention', 'Release cannot be safely retried automatically.');
    return;
  }
  if (safe === 'gate' || playRetry) {
    const all = await workflows(run.repo, sha);
    const name = run.workflow.toLowerCase();
    const product = name.includes('shuttrix')
      ? 'shuttrix checks'
      : name.includes('desktop')
        ? 'desktop checks'
        : name.includes('webos')
          ? 'webos verification'
          : '';
    const specific = all.filter((workflow) => workflow.name.toLowerCase() === product);
    const checks = specific.length ? specific : all.filter((workflow) => /^(checks|lint)$/i.test(workflow.name));
    if (!checks.length) return;
    const results = [];
    for (const check of checks) {
      const result = await latest(run.repo, check.id, sha, 'main');
      results.push(result);
      if (!result && check.dispatch && (await reserve(state, run.repo + ':missing:' + check.id + ':' + sha))) {
        await dispatch(run.repo, check.id, 'main');
        await record(state, run, 'dispatch', 'Started missing checks for the blocked release.');
        log(run.repo + ': started missing ' + check.name + ' for a blocked release');
      }
    }
    if (!verifiedChecks(results, sha, 'main')) return;
  } else {
    const { kind, text } = await diagnostic(run);
    fullRetry = rebuildMissingReleaseCache(run.event, data.jobs, text);
    if (fullRetry) {
      const checks = (await workflows(run.repo, sha)).filter((workflow) => /^(checks|lint)$/i.test(workflow.name));
      const results = await Promise.all(checks.map((check) => latest(run.repo, check.id, sha, 'main')));
      if (!verifiedChecks(results, sha, 'main')) return;
    }
    if (!fullRetry && kind !== 'retry') {
      if (await reserve(state, key))
        await record(state, run, 'attention', 'Release failure is not a recognized transient error.');
      return;
    }
  }
  const latestRun = await latest(run.repo, run.workflowId, sha, 'main', true);
  if (
    (await mainSha(run.repo)) !== sha ||
    latestRun?.id !== run.id ||
    latestRun.status !== 'completed' ||
    latestRun.conclusion !== current.conclusion ||
    latestRun.run_attempt !== current.run_attempt
  )
    return;
  if (!(await reserve(state, key))) return;
  await callGitHub(
    repoPath(run.repo) + '/actions/runs/' + run.id + (fullRetry ? '/rerun' : '/rerun-failed-jobs'),
    'POST',
  );
  forgetRunJobs(run.id);
  forgetOrgStatus();
  await record(
    state,
    run,
    'retry',
    fullRetry
      ? 'Rebuilt a release with a missing cache; original inputs preserved.'
      : playRetry
        ? 'Retried an interrupted Play bundle media upload before edit commit.'
        : 'Retried a release failure before publication.',
  );
  log(run.repo + ': retried a release that failed before publication, run ' + run.id);
}

/** Open a private-repo issue once per exhausted current run. Never publish private CI state to a public repository. */
async function notifyAttention(state: State, runs: WorkflowRun[]): Promise<void> {
  if (process.env.CI_HEAL_NOTICES === 'off') return;
  const now = Date.now();
  const candidates = [...recoveryCandidates(runs, now), ...releaseCandidates(runs, now)];
  const pending = attentionFor(state.events ?? [], state.notices ?? [], state.repairs, candidates, now);
  let delivered = 0;
  for (const event of pending) {
    if (quotaLow() || delivered >= 3) break;
    const run = candidates.find((item) => item.repo === event.repo && item.id === event.runId);
    if (!run || (await mainSha(run.repo)) !== event.sha) continue;
    const actual = await latest(run.repo, run.workflowId, event.sha, 'main');
    if (
      actual?.id !== run.id ||
      actual.status !== 'completed' ||
      !['failure', 'timed_out', 'startup_failure'].includes(actual.conclusion ?? '')
    )
      continue;
    const repository = await read<{ private: boolean; has_issues: boolean }>(repoPath(run.repo));
    delivered++;
    const notice: RecoveryNotice = { repo: run.repo, runId: run.id, sha: event.sha, at: now, status: 'reserved' };
    state.notices = [...(state.notices ?? []), notice];
    if (!repository.private || !repository.has_issues) {
      notice.status = 'unavailable';
      await save(state);
      continue;
    }
    // Persist before the POST. A lost response must not create duplicate issues on restart.
    await save(state);
    try {
      const issue = await post<{ number: number }>(
        repoPath(run.repo) + '/issues',
        noticeIssue(orgName, event, process.env.CI_HEAL_NOTIFY_LOGIN),
      );
      notice.issue = issue.number;
      notice.status = 'created';
      await save(state);
      log(run.repo + ': exhausted recovery issue #' + issue.number);
    } catch (error) {
      notice.status = 'unavailable';
      await save(state);
      log(run.repo + ': could not confirm recovery issue creation: ' + String(error));
    }
  }
}

async function checkAiOnce(state: State): Promise<void> {
  if (process.env.CI_HEAL_AI === 'off' || state.aiProbe) return;
  // Persist before invoking the model; at most one synthetic request for this ledger.
  state.aiProbe = { at: Date.now(), status: 'running' };
  await save(state);
  try {
    state.aiProbe.status = (await probeAiRepair()) ? 'passed' : 'failed';
  } catch {
    state.aiProbe.status = 'failed';
  }
  state.aiProbe.at = Date.now();
  await save(state);
  log('Synthetic AI repair probe: ' + state.aiProbe.status);
}

async function tick(): Promise<void> {
  if (quotaLow()) return;
  const state = await loadState();
  state.heartbeat = Date.now();
  await save(state);
  // Stop interrupted preparations rather than making an unknown duplicate branch or PR.
  for (const repair of state.repairs) {
    try {
      if (repair.phase === 'preparing') await block(state, repair, 'Previous repair preparation was interrupted.');
      if (repair.phase === 'verifying') await verify(state, repair);
      if (repair.phase === 'merged' && Date.now() - (repair.mergedAt ?? 0) < 60 * minute)
        await ensureMainChecks(state, repair);
    } catch (error) {
      log(repair.repo + ': ' + String(error));
    }
  }
  const status = await fetchOrgStatus();
  if (!status.ok) return;
  // Reuse the existing org scan. Limit additional API calls and rotate the oldest coverage records.
  const repos = [...new Set(status.runs.map((run) => run.repo))].sort();
  const audit = state.coverage ?? [];
  for (const repo of repos
    .filter((name) => !audit.some((item) => item.repo === name && Date.now() - item.at < 6 * 3600_000))
    .slice(0, 2)) {
    if (quotaLow()) break;
    try {
      const checks = await workflows(repo, await mainSha(repo));
      state.coverage = [
        ...(state.coverage ?? []).filter((item) => item.repo !== repo),
        coverageOf(repo, Date.now(), checks),
      ];
      await save(state);
    } catch (error) {
      state.coverage = [
        ...(state.coverage ?? []).filter((item) => item.repo !== repo),
        { repo, at: Date.now(), checks: [], missingDispatch: [], unavailable: true },
      ];
      await save(state);
      log(repo + ': coverage audit failed: ' + String(error));
    }
  }
  for (const run of releaseCandidates(status.runs, Date.now())) {
    if (quotaLow()) break;
    try {
      await recoverRelease(state, run);
    } catch (error) {
      log(run.repo + ': ' + String(error));
    }
  }
  for (const run of recoveryCandidates(status.runs, Date.now())) {
    if (quotaLow()) break;
    try {
      await recover(state, run);
    } catch (error) {
      log(run.repo + ': ' + String(error));
      if (
        !(state.events ?? []).some(
          (event) => event.repo === run.repo && event.runId === run.id && event.kind === 'attention',
        )
      )
        await record(state, run, 'attention', 'Automatic recovery failed. See the LocalCI log.');
    }
  }
  try {
    await notifyAttention(state, status.runs);
  } catch (error) {
    log('Recovery notification scan: ' + String(error));
  }
  if (state.aiProbe?.status === 'running') {
    state.aiProbe.status = 'failed';
    await save(state);
  }
  await checkAiOnce(state);
  state.heartbeat = Date.now();
  await save(state);
}

type Loop = { started: boolean; busy: boolean };
const loop = ((globalThis as Record<symbol, Loop | undefined>)[Symbol.for('local-ci.self-heal')] ??= {
  started: false,
  busy: false,
});

/** One production controller for all current and future organisation repositories. */
export function startSelfHealing(): void {
  if (loop.started || process.env.CI_SELF_HEAL === 'off') return;
  loop.started = true;
  const run = async () => {
    if (loop.busy) return;
    loop.busy = true;
    try {
      await tick();
    } catch (error) {
      log(String(error));
    } finally {
      loop.busy = false;
    }
  };
  setTimeout(() => {
    void run();
    setInterval(() => void run(), 5 * minute).unref();
  }, minute).unref();
}
