import type { OrgStatus, RunJob } from './org-types.ts';
import type { Release } from './releases.ts';

export type OrgStore = {
  cached: { at: number; status: Promise<OrgStatus> } | null;
  refreshing: Promise<OrgStatus> | null;
  etagged: Map<string, { etag: string; body: string }>;
  queuedJobs: Map<number, { at: number; updatedAt: string; jobs: Promise<RunJob[]> }>;
  finishedJobs: Map<number, { attempt: number; jobs: Promise<RunJob[]> }>;
  /** When a tab last asked for the status. */
  viewedAt?: number;
  /** Last successful release response; GitHub errors must not erase the inventory. */
  lastReleases?: Release[];
};

// Next bundles this module once for the page and once for the sweep. One store on globalThis
// lets both share the loads, and a cancel by the sweep drops the status the page shows.
// Tests delete it to start empty.
export function orgStore(): OrgStore {
  return ((globalThis as Record<symbol, OrgStore | undefined>)[Symbol.for('local-ci.org-status')] ??= {
    cached: null,
    refreshing: null,
    etagged: new Map(),
    queuedJobs: new Map(),
    finishedJobs: new Map(),
  });
}
