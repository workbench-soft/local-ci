import type { OrgRunner, OrgStatus } from './org-types.ts';
import type { ApiRunner } from './org-api-types.ts';
import { orgStore } from './org-state.ts';
import { getJson } from './github-api.ts';
import { listLatestRuns } from './org-runs.ts';
import { listMyPullRequests } from './org-pull-requests.ts';
import { orgName } from './settings.ts';
import { type ApiRelease, type Release, releasesRepo, toRelease } from './releases.ts';

export async function loadOrgStatus(): Promise<OrgStatus> {
  const store = orgStore();
  try {
    const [runners, runs, releases, pullRequests] = await Promise.allSettled([
      listRunners(), listLatestRuns(), listReleases(), listMyPullRequests(),
    ]);
    if (runs.status === 'rejected') throw runs.reason;
    // A release API failure must not silently replace a previously valid inventory with zero apps.
    const found = releases.status === 'fulfilled' ? releases.value : (store.lastReleases ?? []);
    if (releases.status === 'fulfilled') store.lastReleases = found;
    const releasesError = releases.status === 'rejected' ? String(releases.reason?.message ?? releases.reason) : null;
    const mine = pullRequests.status === 'fulfilled' ? pullRequests.value : [];
    const pullRequestsError = pullRequests.status === 'rejected' ? String(pullRequests.reason?.message ?? pullRequests.reason) : null;
    // Runners need admin:org. Without it the runs still show.
    if (runners.status === 'rejected') {
      return {
        ok: true,
        runners: null,
        runnersError: String(runners.reason?.message ?? runners.reason),
        runs: runs.value,
        releases: found,
        releasesError,
        pullRequests: mine,
        pullRequestsError,
      };
    }
    return {
      ok: true, runners: runners.value, runnersError: null, runs: runs.value,
      releases: found, releasesError, pullRequests: mine, pullRequestsError,
    };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}

async function listRunners(): Promise<OrgRunner[]> {
  const { runners } = await getJson<{ runners: ApiRunner[] }>(`/orgs/${orgName}/actions/runners?per_page=100`);
  return runners.map(({ id, name, os, status, busy, labels }) => ({
    id,
    name,
    os,
    status,
    busy,
    labels: labels.map((label) => label.name),
  }));
}

async function listReleases(): Promise<Release[]> {
  const releases: Release[] = [];
  for (let page = 1; ; page++) {
    // The full media type adds body_html, the notes as GitHub renders and cleans them.
    const batch = await getJson<ApiRelease[]>(
      `/repos/${releasesRepo}/releases?per_page=100&page=${page}`,
      'application/vnd.github.full+json',
    );
    if (!Array.isArray(batch)) throw new Error('GitHub returned an invalid releases list.');
    releases.push(...batch.map(toRelease));
    if (batch.length < 100) break;
  }
  return releases;
}
