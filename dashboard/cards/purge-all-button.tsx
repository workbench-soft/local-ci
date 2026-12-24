'use client';

import { Button } from '@workbench-soft/web-ui';
import { Icon } from './icons';
import { usePurgePlan } from './use-purge-plan';

/** Deletes only the exact loaded selection confirmed at the start. */
export function PurgeAllButton({
  runs,
  onPurging,
}: {
  runs: { repo: string; id: number }[];
  loadedAt: unknown;
  onPurging: (ids: ReadonlySet<number>) => void;
}) {
  const { running, stopping, progress, note, start, stop } = usePurgePlan(onPurging);
  return (
    <div className="run-controls">
      <Button
        variant="danger"
        leadingIcon={<Icon name="trash" />}
        disabled={running || !runs.length}
        onClick={() => start(runs)}
        title="Review and purge only the currently loaded matching runs, with their logs and artifacts"
      >
        {running ? `Purging ${progress?.purged ?? 0} of ${progress?.total ?? 0}` : `Purge loaded runs (${runs.length})`}
      </Button>
      {running && (
        <Button variant="secondary" disabled={stopping} onClick={stop}>
          Stop remaining
        </Button>
      )}
      {running && (
        <span className="muted small" role="status">
          {stopping
            ? 'Stopping after the current batch. Those deletions cannot be undone.'
            : 'Only the confirmed loaded runs are included.'}
        </span>
      )}
      {note && (
        <span className={note.failed ? 'action-error small' : 'muted small'} role={note.failed ? 'alert' : 'status'}>
          {note.text}
        </span>
      )}
    </div>
  );
}
