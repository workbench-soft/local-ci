import { failureOf, type OrgStatus } from './org-status.ts';
import type { LiveJob } from './placement.ts';
import { kindNames } from './runner-kind.ts';
import type { ThisPcStatus } from './this-pc.ts';
import { recoveryOwnsRun, type HealingSnapshot } from './self-heal-view.ts';
import { ago, canStartRunner, longWaitMs, startRunnerCommand, type Problem } from './verdict-types.ts';
import { failedNewest } from './failed-runs.ts';

/** Each open problem, the worst first, with its fix. */
export function problemsOf(
  pc: ThisPcStatus,
  org: OrgStatus,
  live: LiveJob[],
  stuck: { idle: string[]; waiting: LiveJob[] },
  now: number,
  healing?: HealingSnapshot,
): Problem[] {
  const problems: Problem[] = [];
  if (pc.supported) {
    if (!pc.runners.length)
      problems.push({
        key: 'none',
        tone: 'bad',
        title: 'No runner is installed on this PC',
        detail: 'Jobs for this PC wait on GitHub until a runner takes them.',
        fixes: [{ kind: 'copy', label: 'Copy the install command', text: 'runner\\install.ps1' }],
      });
    for (const runner of pc.runners.filter((item) => !item.listener)) {
      const startable = canStartRunner(runner);
      problems.push({
        key: `down-${runner.folder}`,
        tone: 'bad',
        title: `${runner.name ?? runner.folder} ${startable ? 'is stopped' : 'has no detected listener'}`,
        detail: `Its boot task reads ${runner.task ?? 'missing'}. ${startable ? 'Start its stopped task.' : 'Check Runners → Details and inspect the runner logs before choosing recovery.'}`,
        fixes: startable
          ? [{ kind: 'copy', label: 'Copy the start command', text: startRunnerCommand([runner.folder]) }]
          : [],
      });
    }
  }
  if (!org.ok)
    problems.push({ key: 'github', tone: 'bad', title: 'GitHub is out of reach', detail: org.error, fixes: [] });
  else if (org.runners && !org.runners.some((runner) => runner.status === 'online'))
    problems.push({
      key: 'offline',
      tone: 'bad',
      title: 'No runner is online',
      detail: 'GitHub lists each runner of the org as offline, so every job waits.',
      fixes: [],
    });
  if (stuck.idle.length) {
    const jobs = stuck.waiting.length;
    problems.push({
      key: 'stuck',
      tone: 'bad',
      title: `${stuck.idle.join(', ')} ${stuck.idle.length === 1 ? 'sits' : 'sit'} idle while ${jobs} ${jobs === 1 ? 'job waits' : 'jobs wait'}`,
      detail:
        'GitHub reports an idle runner with matching labels. Check Runners → Details and Running now, then inspect the runner logs if the job still waits.',
      fixes: [],
    });
  }
  for (const run of org.ok ? failedNewest(org.runs) : []) {
    if (healing && recoveryOwnsRun(healing, run, now)) continue;
    const failure = failureOf(run);
    problems.push({
      key: `run-${run.id}`,
      tone: 'warn',
      title: `${run.repo} · ${run.workflow} failed${failure?.step ? ` at ${failure.step}` : ''}`,
      detail: `${run.title} · ${run.branch} · ${ago(run.updatedAt, now)} ago`,
      fixes: [
        { kind: 'retry', repo: run.repo, runId: run.id, label: `the ${run.repo} / ${run.workflow} run` },
        { kind: 'open', label: failure?.step ? 'Open the log line' : 'Open the run', href: failure?.url ?? run.url },
      ],
    });
  }
  for (const job of live.filter((item) => item.place === 'waiting' && now - Date.parse(item.since) > longWaitMs))
    if (!stuck.waiting.some((item) => item.key === job.key))
      problems.push({
        key: `wait-${job.key}`,
        tone: 'warn',
        title: `${job.repo} · ${job.workflow} waits ${ago(job.since, now)} for a runner`,
        detail: `It needs ${kindNames[job.kind]}${job.labels.length ? ` with ${job.labels.join(', ')}` : ''}.`,
        fixes: [{ kind: 'open', label: 'Open the run', href: job.url }],
      });
  return problems;
}
