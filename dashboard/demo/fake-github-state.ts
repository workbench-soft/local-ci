import { allRuns } from './fake-github-runs.ts';
import { state } from './fake-github-env.ts';

// Idle keeps the runs that passed, failed adds the failures back, empty has no run at all.
export const runs = allRuns.filter((r) =>
  state === 'empty'
    ? false
    : state === 'idle'
      ? r.conclusion === 'success'
      : state === 'failed'
        ? r.status === 'completed' && r.conclusion !== 'cancelled'
        : state === 'housekeeping' || state === 'providers'
          ? r.repo === 'tickalot'
          : true,
);
// Down stops the last two runners of this PC.
export const down = (i: number) => state === 'down' && i >= 2;
