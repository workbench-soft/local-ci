import type { OrgStatus } from './org-types.ts';
import { type OrgStore, orgStore } from './org-state.ts';
import { loadOrgStatus } from './org-fetch.ts';
import { statusTtl } from './status-ttl.ts';

export type { OrgRunner, WorkflowRun, RunFailure, RunJob, OrgStatus } from './org-types.ts';
export { callGitHub, getJson, githubStatus } from './github-api.ts';
export { failureOf } from './job-data.ts';
export { forgetRunJobs, readJobTimings } from './run-jobs.ts';
export { pickRuns } from './run-selection.ts';
export { statusTtl } from './status-ttl.ts';

const staleMaxMs = 120_000;

/**
 * The org's runners and the latest runs of its repos, kept for statusTtl so open tabs and the sweep share one set of calls.
 * A tab passes viewer: true, which keeps the 20 s pace for 2 minutes.
 * After that the kept status still answers at once while a new load runs in the background.
 */
export function fetchOrgStatus({ viewer = false, urgent = false } = {}): Promise<OrgStatus> {
  const store = orgStore();
  const now = Date.now();
  if (viewer) store.viewedAt = now;
  // The sweep takes the page's pace, so with no tab open a reload comes once a minute.
  const ttl = statusTtl(now, store.viewedAt);
  const kept = store.cached;
  const age = kept ? now - kept.at : Number.POSITIVE_INFINITY;
  if (kept && age < ttl) return kept.status;
  if (!urgent && kept && age < ttl + staleMaxMs) {
    refreshOrgStatus(store);
    return kept.status;
  }
  // The promise goes in the cache before it settles, so requests that arrive meanwhile wait for the same load.
  // A background refresh still running would land older data over it, so it is dropped.
  const status = loadOrgStatus();
  store.cached = { at: Date.now(), status };
  store.refreshing = null;
  return status;
}

function refreshOrgStatus(store: OrgStore): void {
  if (store.refreshing) return;
  const status = loadOrgStatus();
  store.refreshing = status;
  void status.then(() => {
    // A forget meanwhile dropped this load, since a run changed after it began.
    if (store.refreshing !== status) return;
    store.cached = { at: Date.now(), status };
    store.refreshing = null;
  });
}

/** Drops the cached status, so the next render reads GitHub after a run changed. */
export function forgetOrgStatus(): void {
  const store = orgStore();
  store.cached = null;
  store.refreshing = null;
}
