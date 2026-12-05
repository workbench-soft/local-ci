import type { Candidate, ReleaseJob } from './recovery-types.ts';
import { releaseEvidence } from './release-evidence.ts';
import { releaseWorkflow } from './workflow-names.ts';

/** Release recovery is limited to known application pipelines, never the store-wide scheduler. */
export function releaseCandidates<T extends Candidate>(runs: T[], now: number): T[] {
  const latest = new Map<string, T>();
  for (const run of releaseEvidence(runs, true)) {
    if (run.branch !== 'main') continue;
    if (!releaseWorkflow(run.workflow)) continue;
    const target = run.workflow.match(/ ([a-f0-9]{40})$/i)?.[1];
    if (target && target.toLowerCase() !== run.headSha) continue;
    const key = run.repo + ':' + run.workflowId;
    const old = latest.get(key);
    if (!old || run.createdAt > old.createdAt || (run.createdAt === old.createdAt && run.id > old.id))
      latest.set(key, run);
  }
  return [...latest.values()].filter(
    (run) =>
      /^[a-f0-9]{40}$/.test(run.headSha ?? '') &&
      run.status === 'completed' &&
      ['failure', 'timed_out', 'startup_failure'].includes(run.conclusion ?? '') &&
      now - Date.parse(run.createdAt) < 48 * 60 * 60_000,
  );
}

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
