import type { ApiRun } from './org-api-types.ts';
import { releaseWorkflow } from './workflow-names.ts';

/** A workflow_run's raw head_sha describes main, which can advance past its build. */
export function runHeadSha(run: Pick<ApiRun, 'event' | 'name' | 'display_title' | 'head_sha'>): string | undefined {
  if (run.event !== 'workflow_run' || !releaseWorkflow(run.name)) return run.head_sha;
  for (const title of [run.display_title, run.name]) {
    if (!releaseWorkflow(title)) continue;
    const target = title.match(/ ([a-f0-9]{40})$/i)?.[1];
    if (target) return target.toLowerCase();
  }
  // Legacy unnamed callbacks cannot prove which build they published.
  return undefined;
}
