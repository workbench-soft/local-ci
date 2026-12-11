import { type Artifact, activeRunIds, reposToPrune, staleArtifacts } from './artifact-prune.ts';
import { callGitHub, fetchOrgStatus, githubStatus } from './org-status.ts';
import { orgName } from './settings.ts';

// The org's artifact storage is 500 MB on GitHub Free, and old test evidence filled it,
// so uploads failed in Checks. Each finished run leaves only the newest artifact of each name.
const tickMs = 10_000;
const pageMax = 20;

let started = false;
let finished = new Set<number>();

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
  const active = activeRunIds(status.runs);
  for (const repo of next.repos) {
    try {
      await pruneRepo(repo, active);
    } catch (error) {
      console.error(`${new Date().toISOString()} Couldn't prune the artifacts of ${repo}: ${error}`);
    }
  }
  finished = next.finished;
}

async function pruneRepo(repo: string, active: ReadonlySet<number>): Promise<void> {
  const stale = staleArtifacts(await listArtifacts(repo), active);
  let bytes = 0;
  for (const artifact of stale) {
    try {
      await callGitHub(`/repos/${orgName}/${repo}/actions/artifacts/${artifact.id}`, 'DELETE');
    } catch (error) {
      // Another PC or the run itself may have deleted it first.
      if (githubStatus(error) !== 404) throw error;
    }
    bytes += artifact.size_in_bytes;
  }
  if (stale.length === 0) return;
  const mb = (bytes / 1_048_576).toFixed(1);
  console.log(`${new Date().toISOString()} Deleted ${stale.length} older artifacts (${mb} MB) of ${repo}.`);
}

async function listArtifacts(repo: string): Promise<Artifact[]> {
  const all: Artifact[] = [];
  for (let page = 1; page <= pageMax; page++) {
    const response = await callGitHub(`/repos/${orgName}/${repo}/actions/artifacts?per_page=100&page=${page}`);
    const { artifacts } = (await response.json()) as { artifacts: Artifact[] };
    all.push(...artifacts);
    if (artifacts.length < 100) break;
  }
  return all;
}
