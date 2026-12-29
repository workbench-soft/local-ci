import { priorityTarget, windowsLane } from './priority-target.ts';
import type { Phase, Target } from './priority-watch.ts';
import { checkWorkflow, releaseWorkflow } from './workflow-names.ts';
import type { LiveJob } from './placement.ts';
import type { WorkflowRun } from './org-types.ts';
import type { ThisPcStatus } from './this-pc.ts';

export type Section = 'urgent' | 'here' | 'away' | 'unknown' | 'waiting';
export type BoardJob = LiveJob & { priority?: Phase | 'available'; section: Section; type: ReturnType<typeof purpose> };
function purpose(name: string) {
  if (/^(deploy( web| site)?|site)( |$)/i.test(name)) return 'deploy';
  if (releaseWorkflow(name)) return 'release';
  if (checkWorkflow(name) || /\b(ci|checks?|tests?|regressions|simulator|quality|recovery)\b/i.test(name))
    return 'check';
  return 'task';
}

export function board(
  jobs: LiveJob[],
  runs: WorkflowRun[],
  pc: ThisPcStatus,
  active?: (Target & { phase: Phase }) | null,
) {
  const eligible = new Set(runs.filter(priorityTarget).map((r) => r.id));
  const state = new Map(runs.flatMap((r) => r.jobs.map((j) => ['job-' + j.id, j.status] as const)));
  const assigned = new Set(jobs.map((j) => j.runnerName));
  const busy = pc.supported
    ? pc.runners.filter((r) => r.worker && r.name && !assigned.has(r.name)).map((r) => r.name!)
    : [];
  const rows = jobs.map((job): BoardJob => {
    const type = purpose(job.workflow);
    const waiting = job.place === 'waiting' && state.get(job.key) !== 'in_progress';
    let section: Section = 'unknown';
    if (waiting) section = type === 'release' || type === 'deploy' ? 'urgent' : 'waiting';
    else if (job.runnerName) section = job.place === 'local' ? 'here' : 'away';
    return { ...job, type, section };
  });
  const rank = { release: 0, deploy: 1, check: 2, task: 3 };
  rows.sort((a, b) => rank[a.type] - rank[b.type] || a.since.localeCompare(b.since));
  const offered = new Set<number>();
  for (const job of [...rows].sort((a, b) => Number(b.section === 'urgent') - Number(a.section === 'urgent'))) {
    if (offered.has(job.runId)) continue;
    if (active?.id === job.runId && active.repo === job.repo) job.priority = active.phase;
    else if (eligible.has(job.runId) && state.get(job.key) === 'queued' && windowsLane(job.labels))
      job.priority = 'available';
    else continue;
    offered.add(job.runId);
  }
  return { rows, busy };
}
