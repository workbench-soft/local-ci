import { blacksmithMinutes } from './blacksmith-usage.ts';
import { readCloudPolicy } from './cloud-policy-store.ts';
import { cancelPausedBlacksmith, restartStuck } from './cloud-recovery.ts';
import { pickRoutes, stuckOnBlacksmith } from './cloud-route.ts';
import type { RouterStore } from './cloud-router.ts';
import { setCloudVariables } from './cloud-variables.ts';
import { getJson } from './github-api.ts';
import { quotaLow } from './github-budget.ts';
import { githubMinutes, runningMinutes } from './github-usage.ts';
import { fetchOrgStatus } from './org-status.ts';
import { orgName } from './settings.ts';

const usageMs = 15 * 60_000;
const appsMs = 10 * 60_000;
const downMs = 60 * 60_000;
const githubMs = 10 * 60_000;

export async function tickCloudRouter(store: RouterStore, now: number): Promise<string | null> {
  const state = store.state;
  const errors: string[] = [];
  const report = (error: unknown) => errors.push(error instanceof Error ? error.message : String(error));
  const { policy, error } = await readCloudPolicy(true);
  if (error) report(error);
  const status = await fetchOrgStatus();
  if (!status.ok) report(status.error);
  const runs = status.ok ? status.runs : [];
  state.oracleOnline =
    status.ok &&
    !!status.runners?.some(
      (runner) => runner.status === 'online' && runner.labels.some((label) => label.toLowerCase() === 'oracle'),
    );
  // Stop paid work even if a later usage query or variable write fails.
  if (!policy.blacksmith) {
    state.used = null;
    state.blacksmithInstalled = false;
    store.appsAt = 0;
    store.usageAt = 0;
    await cancelPausedBlacksmith(store, runs).catch(report);
  }
  const low = quotaLow(now);
  if (policy.blacksmith && !low && now - store.appsAt > appsMs) {
    store.appsAt = now;
    try {
      const { installations } = await getJson<{ installations: { app_slug: string; suspended_at?: string | null }[] }>(
        `/orgs/${orgName}/installations`,
        undefined,
        true,
      );
      state.blacksmithInstalled = installations.some((app) => app.app_slug.includes('blacksmith') && !app.suspended_at);
    } catch (failure) {
      state.blacksmithInstalled = false;
      report(failure);
    }
  }
  if (policy.blacksmith && !low && state.blacksmithInstalled && now - store.usageAt > usageMs) {
    store.usageAt = now;
    try {
      state.used = await blacksmithMinutes(new Date(now));
    } catch (failure) {
      state.used = null;
      report(failure);
    }
  }
  if (!low && now - store.githubAt > githubMs) {
    store.githubAt = now;
    try {
      state.githubUsed = await githubMinutes(new Date(now));
    } catch (failure) {
      state.githubUsed = null;
      report(failure);
    }
  }
  state.githubRunning = runningMinutes(runs, now);
  const stuck = policy.blacksmith ? stuckOnBlacksmith(runs, now) : [];
  if (stuck.length && now > state.blacksmithDownUntil) state.blacksmithDownUntil = now + downMs;
  const routes = pickRoutes({
    policy,
    oracleOnline: state.oracleOnline,
    blacksmithOn: !low && state.blacksmithInstalled && now > state.blacksmithDownUntil,
    blacksmithUsed: state.used,
    blacksmithBudget: state.budget,
    githubUsed: state.githubUsed === null || !status.ok || low ? null : state.githubUsed + state.githubRunning,
    githubBudget: state.githubStop,
  });
  try {
    await setCloudVariables(store, routes, now);
    state.routes = routes;
    state.at = now;
    if (policy.blacksmith) await restartStuck(store, stuck);
  } catch (failure) {
    report(failure);
  }
  return errors.length ? errors.join('; ') : null;
}
