'use client';

import { Icon } from './icons';
import { canRetryRun } from '@/status/retry-policy';
import { RetryRunButtons } from './retry-run-buttons';
import { useRunControls } from './use-run-controls';

/** Stop and Purge for one run. A finished run gets Purge only. */
export function RunControls({
  repo,
  runId,
  active,
  status = '',
  conclusion = null,
  label,
  onPurging,
  showPurge = true,
  stopText = 'Stop',
}: {
  repo: string;
  runId: number;
  active: boolean;
  status?: string;
  conclusion?: string | null;
  label: string;
  onPurging?: (purging: boolean) => void;
  showPurge?: boolean;
  stopText?: string;
}) {
  const { pending, busy, stop, error, recheck, run } = useRunControls(repo, runId, label, onPurging);

  // The name starts with the words on the button, so a screen reader hears Stopping, Stopped and Purging too.
  const stopWords =
    busy === 'stop' || stop === 'waiting'
      ? 'Stopping'
      : stop === 'stopped'
        ? 'Stopped'
        : stop === 'unconfirmed'
          ? 'Unconfirmed'
          : stopText;
  const purgeWords = busy === 'purge' ? 'Purging' : 'Purge';
  return (
    <div className={`run-controls${error || stop === 'unconfirmed' || stop === 'waiting' ? ' has-feedback' : ''}`}>
      {canRetryRun(status, conclusion) && <RetryRunButtons repo={repo} runId={runId} label={label} includeFailedJobs />}
      {(active || stop !== 'idle') && (
        <button
          type="button"
          className="action"
          disabled={pending || stop !== 'idle'}
          onClick={() => run('stop')}
          aria-label={`${stopWords} ${label}`}
          title="Force cancel the run on GitHub, so its runner takes the next job"
        >
          <Icon name="stop" />
          {stopWords}
        </button>
      )}
      {showPurge && (
        <button
          type="button"
          className="action danger"
          disabled={pending}
          onClick={() => run('purge')}
          aria-label={`${purgeWords} ${label}`}
          title="Force cancel the run, then delete it with its logs and artifacts"
        >
          <Icon name="trash" />
          {purgeWords}
        </button>
      )}
      {stop === 'unconfirmed' && (
        <button
          type="button"
          className="action"
          onClick={recheck}
          disabled={pending}
          aria-label={`Check stop status for ${label}`}
        >
          Check stop status
        </button>
      )}
      {stop === 'waiting' && (
        <span className="muted small" role="status">
          Cancellation requested; waiting for GitHub to confirm.
        </span>
      )}
      {error && (
        <span className="action-error small" role="alert">
          {error}
        </span>
      )}
    </div>
  );
}
