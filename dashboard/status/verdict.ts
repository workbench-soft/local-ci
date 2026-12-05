import type { LiveJob } from './placement.ts';
import type { HistoryRun } from './run-history-file.ts';
import { computeTrends, outcomeOf } from './trends.ts';
import { dayMs, type Verdict, type Problem } from './verdict-types.ts';

export type { Fix, Problem, Verdict, VerdictTone } from './verdict-types.ts';
export { longWaitMs, startRunnerCommand } from './verdict-types.ts';
export { failedNewest } from './failed-runs.ts';
export { problemsOf } from './problems.ts';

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
