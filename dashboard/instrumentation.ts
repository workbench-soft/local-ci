// Next calls register once as the server starts, so the sweep runs with no tab open.
// Only the built server sweeps and routes, so a dev server in a worktree changes no org run or variable.
export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs' || process.env.NODE_ENV !== 'production') return;
  // The kept jobs load before the first sweep, so a restart doesn't read them again.
  const { startFinishedJobsFile } = await import('./status/finished-jobs-file.ts');
  await startFinishedJobsFile();
  const { startCancellingSuperseded } = await import('./status/cancel-superseded.ts');
  startCancellingSuperseded();
  const { startCloudRouter } = await import('./status/cloud-router.ts');
  startCloudRouter();
  const { startRunHistory } = await import('./status/run-history.ts');
  startRunHistory();
  const { startBudgetLog } = await import('./status/github-budget.ts');
  startBudgetLog();
  const { startPlayTick } = await import('./status/play-tick.ts');
  startPlayTick();
  const { startSelfHealing } = await import('./status/self-heal.ts');
  startSelfHealing();
}
