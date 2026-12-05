'use client';

import { useEffect, useState, useTransition } from 'react';
import { runFinished } from '@/status/run-actions';
import { waitForRun } from '@/status/wait-for-run';

export function useStopConfirmation(repo: string, runId: number) {
  const [state, setState] = useState<'idle' | 'waiting' | 'stopped' | 'unconfirmed'>('idle');
  const [error, setError] = useState<string | null>(null);
  const [, startTransition] = useTransition();
  useEffect(() => {
    if (state !== 'waiting') return;
    const controller = new AbortController();
    startTransition(async () => {
      const result = await waitForRun(() => runFinished(repo, runId), controller.signal);
      if (!result) return;
      setState(result.ok && result.finished ? 'stopped' : 'unconfirmed');
      setError(result.ok ? null : result.error);
    });
    return () => controller.abort();
  }, [repo, runId, state]);
  const recheck = () => {
    setError(null);
    setState('waiting');
  };
  return { state, setState, error, recheck };
}
