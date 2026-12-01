import { toneOfRun, type Tone } from './headline.ts';
import { failureOf, type OrgStatus, type WorkflowRun } from './org-status.ts';
import type { LiveJob } from './placement.ts';
import type { HistoryRun } from './run-history-file.ts';
import { kindNames } from './runner-kind.ts';
import { runnerTaskName, type ThisPcStatus } from './this-pc.ts';
import { computeTrends, outcomeOf } from './trends.ts';
import { recoveryOwnsRun, type HealingSnapshot } from './self-heal-view.ts';

const minuteMs = 60_000;
const dayMs = 86_400_000;
/** A job that waits this long for a runner needs a look, even with no runner down. */
export const longWaitMs = 10 * minuteMs;

export type VerdictTone = Exclude<Tone, 'muted'>;
export type Verdict = { tone: VerdictTone; title: string };

/** What to do about a problem: copy a command, retry the failed jobs of a run, or open a page. */
export type Fix =
  | { kind: 'copy'; label: string; text: string }
  | { kind: 'retry'; repo: string; runId: number; label: string }
  | { kind: 'open'; label: string; href: string };

export type Problem = { key: string; tone: 'bad' | 'warn'; title: string; detail: string; fixes: Fix[] };

/** Starts a runner's boot task. The task runs as SYSTEM, so the line raises itself to admin first. */
export const restartCommand = (folders: string[]) =>
  `Start-Process powershell -Verb RunAs -ArgumentList '-NoProfile -Command ${folders
    .map((folder) => `Start-ScheduledTask -TaskName ''${runnerTaskName(folder)}''`)
    .join('; ')}'`;

const ago = (since: string, now: number) => {
  const minutes = Math.max(1, Math.round((now - Date.parse(since)) / minuteMs));
  return minutes < 60 ? `${minutes} min` : `${Math.round(minutes / 60)} h`;
};

/** The newest finished run of each repo, workflow and branch that failed, with no newer run on its way. */
export function failedNewest(runs: WorkflowRun[]): WorkflowRun[] {
  const groups = new Map<string, WorkflowRun[]>();
  for (const run of runs) {
    const key = `${run.repo}\n${run.workflow}\n${run.branch}`;
    groups.set(key, [...(groups.get(key) ?? []), run]);
  }
  return [...groups.values()].flatMap((group) => {
    const newest = group.toSorted((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))[0];
    return newest.status === 'completed' && toneOfRun(newest) === 'bad' ? [newest] : [];
  });
}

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
    for (const runner of pc.runners.filter((item) => !item.listener))
      problems.push({
        key: `down-${runner.folder}`,
        tone: 'bad',
        title: `${runner.name ?? runner.folder} is stopped`,
        detail: `Its boot task reads ${runner.task ?? 'missing'}. The runner takes no job until it starts again.`,
        fixes: [{ kind: 'copy', label: 'Copy the restart command', text: restartCommand([runner.folder]) }],
      });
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
    const folders = pc.supported
      ? pc.runners.filter((runner) => stuck.idle.includes(runner.name ?? runner.folder)).map((runner) => runner.folder)
      : [];
    const jobs = stuck.waiting.length;
    problems.push({
      key: 'stuck',
      tone: 'bad',
      title: `${stuck.idle.join(', ')} ${stuck.idle.length === 1 ? 'sits' : 'sit'} idle while ${jobs} ${jobs === 1 ? 'job waits' : 'jobs wait'}`,
      detail: "GitHub doesn't hand the jobs over. A restart of the runner's boot task, or of the PC, clears it.",
      fixes: folders.length ? [{ kind: 'copy', label: 'Copy the restart command', text: restartCommand(folders) }] : [],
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

/** The answer at the top: fine, building, needs a hand, or down. */
export function verdictOf(problems: Problem[], live: LiveJob[]): Verdict {
  if (problems.some((problem) => problem.tone === 'bad')) return { tone: 'bad', title: 'CI is down' };
  if (problems.length) return { tone: 'warn', title: 'CI needs a hand' };
  if (live.length) return { tone: 'busy', title: 'CI is building' };
  return { tone: 'ok', title: 'CI is fine' };
}

const failShare = (runs: HistoryRun[]) => {
  const counted = runs.filter((run) => outcomeOf(run) === 'success' || outcomeOf(run) === 'failure');
  return counted.length ? counted.filter((run) => outcomeOf(run) === 'failure').length / counted.length : null;
};

/** The four numbers beside the verdict, and the daily failed share of 14 days for the line under the last one. */
export function verdictNumbers(live: LiveJob[], runs: HistoryRun[], now: number) {
  const since = (from: number, to = now) =>
    runs.filter((run) => Date.parse(run.createdAt) >= now - from && Date.parse(run.createdAt) < to);
  const days = computeTrends(runs, { now, days: 14 }).days;
  return {
    building: live.filter((job) => job.place !== 'waiting').length,
    waiting: live.filter((job) => job.place === 'waiting').length,
    failedDay: since(dayMs).filter((run) => outcomeOf(run) === 'failure').length,
    share: failShare(since(7 * dayMs)),
    shareBefore: failShare(since(14 * dayMs, now - 7 * dayMs)),
    line: days.map((day) =>
      day.success + day.failure
        ? { key: day.key, share: day.failure / (day.success + day.failure) }
        : { key: day.key, share: null },
    ),
  };
}

export type VerdictNumbers = ReturnType<typeof verdictNumbers>;
