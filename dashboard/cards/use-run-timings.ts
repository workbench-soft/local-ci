'use client';

import { useEffect, useState, useTransition } from 'react';
import type { JobTiming } from '@/status/durations';
import { runTimings } from '@/status/run-actions';
import { withDeadline } from '@/status/deadline';
import { settled } from '@/status/settle';

export function useRunTimings(repo: string, runId: number, refreshKey: number) {
  const key = `${repo}/${runId}`;
  const [data, setData] = useState<{ key: string; jobs: JobTiming[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [retryKey, setRetryKey] = useState(0);
  const [loading, setLoading] = useState(true);
  const [, startTransition] = useTransition();
  useEffect(() => {
    let current = true;
    setLoading(true);
    setError(null);
    startTransition(async () => {
      const result = await settled(withDeadline(runTimings(repo, runId)));
      if (!current) return;
      if (result.ok) setData({ key, jobs: result.jobs });
      else setError(result.error);
      setLoading(false);
    });
    return () => {
      current = false;
    };
  }, [key, repo, runId, refreshKey, retryKey]);
  return { jobs: data?.key === key ? data.jobs : null, error, loading, retry: () => setRetryKey((value) => value + 1) };
}
