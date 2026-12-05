'use client';

import { useRef, useState, useTransition } from 'react';
import { purgeRunById, stopRun } from '@/status/run-actions';
import { settled } from '@/status/settle';
import { withDeadline } from '@/status/deadline';
import { useStopConfirmation } from './use-stop-confirmation';

export function useRunControls(repo: string, runId: number, label: string, onPurging?: (purging: boolean) => void) {
  const [pending, startTransition] = useTransition();
  const lock = useRef(false);
  const [busy, setBusy] = useState<'stop' | 'purge' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const stop = useStopConfirmation(repo, runId);
  const run = (kind: 'stop' | 'purge') => {
    if (lock.current) return;
    const question =
      kind === 'stop'
        ? `Force-stop ${label}? Its current jobs and child processes will be cancelled.`
        : `Purge ${label}? GitHub stops the run and deletes it with its logs and artifacts. There is no undo.`;
    if (!window.confirm(question)) return;
    lock.current = true;
    setBusy(kind);
    setError(null);
    if (kind === 'purge') onPurging?.(true);
    startTransition(async () => {
      try {
        const result = await settled(
          withDeadline(kind === 'stop' ? stopRun(repo, runId) : purgeRunById(repo, runId), 120_000),
        );
        if (kind === 'stop') stop.setState(result.ok ? 'waiting' : 'unconfirmed');
        if (!result.ok) {
          setError(`${result.error} The outcome is unconfirmed; check the run before trying again.`);
          if (kind === 'purge') onPurging?.(false);
        }
      } finally {
        lock.current = false;
        setBusy(null);
      }
    });
  };
  const recheck = () => {
    setError(null);
    stop.recheck();
  };
  return { pending, busy, error: error ?? stop.error, stop: stop.state, recheck, run };
}
