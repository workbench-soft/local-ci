'use client';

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
      <button
        type="button"
        className="action danger"
        disabled={running || !runs.length}
        onClick={() => start(runs)}
        title="Review and purge only the currently loaded matching runs, with their logs and artifacts"
      >
        <Icon name="trash" />
        {running ? `Purging ${progress?.purged ?? 0} of ${progress?.total ?? 0}` : `Purge loaded runs (${runs.length})`}
      </button>
      {running && (
        <button type="button" className="action" disabled={stopping} onClick={stop}>
          Stop remaining
        </button>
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
