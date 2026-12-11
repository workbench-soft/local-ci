import { type Artifact, type RunStates, reposToPrune, runStates, staleArtifacts } from './artifact-prune.ts';
import { callGitHub, fetchOrgStatus, getJson, githubStatus } from './org-status.ts';
import { orgName } from './settings.ts';

// The org's artifact storage is 500 MB on GitHub Free, and old test evidence filled it,
// so uploads failed in Checks. A run that passed leaves none; a failed one, its newest for a day.
const tickMs = 10_000;
const pageMax = 20;
// A delete costs 5 of the page's 100 GitHub points a minute, so one pass takes at most 25.
const deleteMax = 5;
// An artifact turns a day old with no new run, so each repo gets a pass every hour too.
const sweepMs = 60 * 60_000;
let sweptAt = 0;

let started = false;
let finished = new Set<number>();
// Repos with older artifacts left, kept across ticks until a pass deletes the last of them.
const pending = new Set<string>();

/** The production server alone deletes each artifact that a newer one of the same name replaced. */
export function startPruningArtifacts(): void {
  if (started || process.env.PRUNE_ARTIFACTS === 'off') return;
  started = true;
  let busy = false;
  const tick = async () => {
    if (busy) return;
    busy = true;
    try {
      await pruneFinished();
    } catch (error) {
      console.error(`${new Date().toISOString()} Couldn't prune artifacts: ${error}`);
    } finally {
      busy = false;
    }
  };
  setInterval(tick, tickMs).unref();
  void tick();
}

async function pruneFinished(): Promise<void> {
  const status = await fetchOrgStatus();
  if (!status.ok) return;
  const next = reposToPrune(status.runs, finished);
  finished = next.finished;
  for (const repo of next.repos) pending.add(repo);
  if (Date.now() - sweptAt > sweepMs) {
    sweptAt = Date.now();
    for (const run of status.runs) pending.add(run.repo);
  }
  const runs = runStates(status.runs);
  for (const repo of pending) {
    try {
      if (await pruneRepo(repo, runs)) pending.delete(repo);
    } catch (error) {
      // The page held the call back to keep its GitHub budget; the repo stays for the next tick.
      if (githubStatus(error) === 429) return;
      pending.delete(repo);
      console.error(`${new Date().toISOString()} Couldn't prune the artifacts of ${repo}: ${error}`);
    }
  }
}

/** Deletes up to deleteMax older artifacts of the repo. True once none is left. */
async function pruneRepo(repo: string, runs: RunStates): Promise<boolean> {
  const stale = staleArtifacts(await listArtifacts(repo), runs);
  const batch = stale.slice(0, deleteMax);
  let bytes = 0;
  try {
    for (const artifact of batch) {
      try {
        await callGitHub(`/repos/${orgName}/${repo}/actions/artifacts/${artifact.id}`, 'DELETE');
        bytes += artifact.size_in_bytes;
      } catch (error) {
        // Another PC or the run itself may have deleted it first.
        if (githubStatus(error) !== 404) throw error;
      }
    }
  } finally {
    if (bytes > 0) {
      const mb = (bytes / 1_048_576).toFixed(1);
      console.log(`${new Date().toISOString()} Deleted older artifacts (${mb} MB) of ${repo}.`);
    }
  }
  return stale.length <= deleteMax;
}

async function listArtifacts(repo: string): Promise<Artifact[]> {
  const all: Artifact[] = [];
  for (let page = 1; page <= pageMax; page++) {
    // A kept answer would list artifacts already deleted, and each would cost a delete again.
    const path = `/repos/${orgName}/${repo}/actions/artifacts?per_page=100&page=${page}`;
    const { artifacts } = await getJson<{ artifacts: Artifact[] }>(path, undefined, true);
    all.push(...artifacts);
    if (artifacts.length < 100) break;
  }
  return all;
}
