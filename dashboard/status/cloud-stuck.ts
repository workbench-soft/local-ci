// A cloud runner picks a job up within a minute, so 5 minutes in the queue means it is missing or down.
export const stuckAfterMs = 5 * 60_000;

/** Runs with a job that waits for Blacksmith longer than the stuck limit. */
export function stuckOnBlacksmith<
  R extends { id: number; jobs: { status: string; labels: string[]; startedAt: string | null }[]; createdAt: string },
>(runs: R[], now: number): R[] {
  return runs.filter((run) =>
    run.jobs.some(
      (job) =>
        job.status === 'queued' &&
        job.labels.some((label) => label.toLowerCase().startsWith('blacksmith')) &&
        now - Date.parse(job.startedAt ?? run.createdAt) > stuckAfterMs,
    ),
  );
}
