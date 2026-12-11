// Next calls register once as the server starts, so the sweep runs with no tab open.
// Only the built server sweeps and routes, so a dev server in a worktree changes no org run or variable.
export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs' || process.env.NODE_ENV !== 'production') return;
  // The kept jobs load before the first sweep, so a restart doesn't read them again.
  const { startFinishedJobsFile } = await import('./status/finished-jobs-file.ts');
  await startFinishedJobsFile();
  // The ETags and the hour spend load too, so a restart answers 304 where nothing changed.
  const { startGitHubCacheFile } = await import('./status/github-cache-file.ts');
  await startGitHubCacheFile();
  const { startRunHistory } = await import('./status/run-history.ts');
  startRunHistory();
  const { startBudgetLog } = await import('./status/github-budget.ts');
  startBudgetLog();
  // The loops that act on the whole org run on one PC at a time.
  const { startCancellingSuperseded } = await import('./status/cancel-superseded.ts');
  const { startPruningArtifacts } = await import('./status/artifact-pruner.ts');
  const { startCloudRouter } = await import('./status/cloud-router.ts');
  const { startPlayTick } = await import('./status/play-tick.ts');
  const { startSelfHealing } = await import('./status/self-heal.ts');
  const { startWhenLeader } = await import('./status/org-leader.ts');
  startWhenLeader(() => {
    startCancellingSuperseded();
    startPruningArtifacts();
    startCloudRouter();
    startPlayTick();
    startSelfHealing();
  });
}
