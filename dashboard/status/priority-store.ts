import { setTimeout as delay } from 'node:timers/promises';
import { forgetOrgStatus, forgetRunJobs } from './org-status.ts';
import { priorityWatch } from './priority-watch.ts';

export function priorityStore() {
  const root = globalThis as typeof globalThis & { localCiPriority?: ReturnType<typeof priorityWatch> };
  return (root.localCiPriority ??= priorityWatch(
    (ms) => delay(ms),
    (id) => {
      forgetRunJobs(id);
      forgetOrgStatus();
    },
  ));
}
