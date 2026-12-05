import type { Tone } from './headline.ts';
import { runnerTaskName, type PcRunner } from './this-pc.ts';

export const minuteMs = 60_000;
export const dayMs = 86_400_000;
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

/** A start action is useful only when the observed task is ready and no process is active. */
export const canStartRunner = (runner: PcRunner) => runner.task === 'Ready' && !runner.listener && !runner.worker;

/** Starts a stopped runner task with elevation; it does not restart an already-running task. */
export const startRunnerCommand = (folders: string[]) =>
  `Start-Process powershell -Verb RunAs -ArgumentList '-NoProfile -Command ${folders
    .map((folder) => `Start-ScheduledTask -TaskName ''${runnerTaskName(folder)}''`)
    .join('; ')}'`;

export const ago = (since: string, now: number) => {
  const minutes = Math.max(1, Math.round((now - Date.parse(since)) / minuteMs));
  return minutes < 60 ? `${minutes} min` : `${Math.round(minutes / 60)} h`;
};
