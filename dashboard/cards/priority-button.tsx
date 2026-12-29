'use client';
import { Button } from '@workbench-soft/web-ui';
import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslation } from 'react-i18next';
import { changePriority } from '@/status/priority-actions';
import type { BoardJob } from '@/status/board';

type Props = { job: BoardJob; phase: NonNullable<BoardJob['priority']> };
export function PriorityButton({ job, phase }: Props) {
  const { t } = useTranslation();
  const router = useRouter();
  const [busy, begin] = useTransition();
  const [message, setMessage] = useState('');
  const active = phase !== 'available' && phase !== 'workerError';
  const label = active ? 'withdraw' : 'prioritize';
  function click() {
    if (busy) return;
    setMessage('');
    begin(async () => {
      try {
        const result = await changePriority(job.repo, job.runId, active);
        if (['workerError', 'unsupported', 'staleRun', 'withdrawn'].includes(result)) setMessage(result);
        router.refresh();
      } catch {
        setMessage('workerError');
      }
    });
  }
  const feedback = busy ? 'validating' : phase === 'available' ? message : phase;
  return (
    <div className="board-priority">
      <Button
        variant={active ? 'secondary' : 'primary'}
        disabled={busy}
        onClick={click}
        aria-label={t(label) + ' · ' + job.repo + ' · ' + job.workflow}
      >
        {t(label)}
      </Button>
      {feedback && (
        <span className="small" role="status">
          {t(feedback)}
        </span>
      )}
    </div>
  );
}
