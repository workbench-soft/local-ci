/** An artifact as GET /repos/{owner}/{repo}/actions/artifacts lists it. */
export type Artifact = {
  id: number;
  name: string;
  size_in_bytes: number;
  expired: boolean;
  created_at: string;
  workflow_run?: { id?: number | null } | null;
};

type Run = { id: number; repo: string; status: string };

// A name that carries a commit id, such as kinetic-benchmark-<sha>, gets a new name on each commit.
// Folding the id keeps only the newest of those too.
export function artifactKey(name: string): string {
  return name.replace(/[0-9a-f]{40}/g, '*');
}

/**
 * Every live artifact but the newest of its name. An artifact of a run still going stays,
 * since a later job of that run may download it.
 */
export function staleArtifacts(artifacts: Artifact[], activeRuns: ReadonlySet<number>): Artifact[] {
  const live = artifacts.filter((artifact) => !artifact.expired);
  const newest = new Map<string, Artifact>();
  for (const artifact of live) {
    const key = artifactKey(artifact.name);
    const kept = newest.get(key);
    if (!kept || artifact.created_at > kept.created_at) newest.set(key, artifact);
  }
  return live.filter(
    (artifact) =>
      newest.get(artifactKey(artifact.name)) !== artifact && !activeRuns.has(artifact.workflow_run?.id ?? -1),
  );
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

/** The runs still queued or going, whose artifacts stay. */
export function activeRunIds(runs: Run[]): Set<number> {
  return new Set(runs.filter((run) => run.status !== 'completed').map((run) => run.id));
}
