'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, useTransition } from 'react';
import { purgeAllRuns } from '@/status/run-actions';
import { executePurge, planPurge, purgeSummary, type PurgeProgress } from '@/status/purge-plan';

export function usePurgePlan(onPurging: (ids: ReadonlySet<number>) => void) {
  const router = useRouter();
  const controller = useRef<AbortController | null>(null);
  const [, startTransition] = useTransition();
  const [running, setRunning] = useState(false);
  const [stopping, setStopping] = useState(false);
  const [progress, setProgress] = useState<PurgeProgress | null>(null);
  const [note, setNote] = useState<{ text: string; failed: boolean } | null>(null);
  useEffect(() => () => controller.current?.abort(), []);

  const start = (runs: { repo: string; id: number }[]) => {
    if (controller.current || !runs.length) return;
    const plan = planPurge(runs);
    const repos = [...new Set(plan.map((run) => run.repo))].join(', ');
    if (
      !window.confirm(
        `Purge these ${plan.length} loaded runs from ${repos}? This stops them and deletes their logs and artifacts. Older runs and runs loaded later are not included. There is no undo.`,
      )
    )
      return;
    const abort = new AbortController();
    controller.current = abort;
    setRunning(true);
    setStopping(false);
    setNote(null);
    setProgress({ total: plan.length, purged: 0, failed: 0, uncertain: 0, remaining: plan.length, error: null });
    onPurging(new Set(plan.map((run) => run.runId)));
    startTransition(async () => {
      try {
        const result = await executePurge(plan, purgeAllRuns, abort.signal, setProgress);
        setNote({ text: purgeSummary(result), failed: Boolean(result.failed || result.uncertain || result.error) });
      } finally {
        controller.current = null;
        onPurging(new Set());
        setRunning(false);
        router.refresh();
      }
    });
  };
  const stop = () => {
    controller.current?.abort();
    setStopping(true);
  };
  return { running, stopping, progress, note, start, stop };
}
