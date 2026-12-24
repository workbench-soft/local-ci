'use client';

import { Button } from '@workbench-soft/web-ui';
import { useRunTimings } from './use-run-timings';
import { TimingJobs } from './timing-jobs';

/** The run stays open after an error, with an in-place retry and last known data. */
export function RunTimings({
  repo,
  runId,
  active,
  now,
}: {
  repo: string;
  runId: number;
  active: boolean;
  now: number;
}) {
  const { jobs, error, loading, retry } = useRunTimings(repo, runId, active ? now : 0);
  return (
    <section aria-label="Job and step timings" aria-busy={loading}>
      {loading && (
        <p className="muted small" role="status">
          {jobs ? 'Refreshing the steps…' : 'Reading the steps…'}
        </p>
      )}
      {error && (
        <div className="run-controls">
          <p className="error small" role="alert">
            Could not read the steps. {error} {jobs ? 'The steps below are from the last successful check.' : ''}
          </p>
          <Button variant="secondary" disabled={loading} onClick={retry}>
            Retry timings
          </Button>
        </div>
      )}
      {jobs?.length === 0 && <p className="muted small">GitHub lists no jobs for this run.</p>}
      {jobs && jobs.length > 0 && <TimingJobs jobs={jobs} />}
    </section>
  );
}
