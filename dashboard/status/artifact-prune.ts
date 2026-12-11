/** An artifact as GET /repos/{owner}/{repo}/actions/artifacts lists it. */
export type Artifact = {
  id: number;
  name: string;
  size_in_bytes: number;
  expired: boolean;
  created_at: string;
  workflow_run?: { id?: number | null } | null;
};

type Run = { id: number; repo: string; status: string; conclusion?: string | null };

// A name that carries a commit id, such as kinetic-benchmark-<sha>, gets a new name on each commit.
// Folding the id keeps only the newest of those too.
export function artifactKey(name: string): string {
  return name.replace(/[0-9a-f]{40}/g, '*');
}

/** The runs a pass looks at: those still going keep their artifacts, those that passed need none. */
export type RunStates = { active: ReadonlySet<number>; passed: ReadonlySet<number> };

// Failure evidence helps for a day; after that a newer run has usually replaced it.
export const maxAgeMs = 24 * 60 * 60_000;

/**
 * Every live artifact the org no longer needs: those of a run that passed, those older than a day,
 * and all but the newest of each name. An artifact of a run still going stays,
 * since a later job of that run may download it.
 */
export function staleArtifacts(artifacts: Artifact[], runs: RunStates, now = Date.now()): Artifact[] {
  const live = artifacts.filter((artifact) => !artifact.expired);
  const newest = new Map<string, Artifact>();
  for (const artifact of live) {
    const key = artifactKey(artifact.name);
    const kept = newest.get(key);
    if (!kept || artifact.created_at > kept.created_at) newest.set(key, artifact);
  }
  return live.filter((artifact) => {
    const run = artifact.workflow_run?.id ?? -1;
    if (runs.active.has(run)) return false;
    if (runs.passed.has(run)) return true;
    if (now - Date.parse(artifact.created_at) > maxAgeMs) return true;
    return newest.get(artifactKey(artifact.name)) !== artifact;
  });
}

/**
 * The repos with a run that finished since the last look, and the finished runs to remember.
 * With nothing remembered, as after a restart, each repo with a finished run gets a pass.
 */
export function reposToPrune(
  runs: Run[],
  finished: ReadonlySet<number>,
): { repos: Set<string>; finished: Set<number> } {
  const repos = new Set<string>();
  const seen = new Set<number>();
  for (const run of runs) {
    if (run.status !== 'completed') continue;
    seen.add(run.id);
    if (!finished.has(run.id)) repos.add(run.repo);
  }
  return { repos, finished: seen };
}

/** The runs still queued or going, and the finished runs that passed. */
export function runStates(runs: Run[]): RunStates {
  const active = new Set<number>();
  const passed = new Set<number>();
  for (const run of runs) {
    if (run.status !== 'completed') active.add(run.id);
    else if (run.conclusion === 'success') passed.add(run.id);
  }
  return { active, passed };
}
