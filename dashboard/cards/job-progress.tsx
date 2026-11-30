import type { LiveJob } from '@/status/placement';
import { jobProgress } from '@/status/progress';

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** The step, a bar and the time left of a running job. A job without steps or a past run gets none. */
export function JobProgress({ job, now }: { job: LiveJob; now: number }) {
  if (!job.steps || (!job.steps.total && !job.typicalMs)) return null;
  const { fraction, step, time, over } = jobProgress(job.steps, job.typicalMs, job.since, now);
  const percent = Math.round(fraction * 100);
  return (
    <div className="progress">
      <div
        className={over ? 'meter over' : 'meter'}
        role="progressbar"
        aria-label={`${job.repo} / ${job.workflow} progress`}
        aria-valuenow={percent}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuetext={[`${percent}%`, step, time].filter(Boolean).join(', ')}
      >
        <span style={{ width: `${percent}%` }} />
      </div>
      <div className="progress-text small">
        <span>{step ? capital(step) : `${percent}%`}</span>
        {time && <span className={over ? 'over-text' : 'muted'}>{capital(time)}</span>}
      </div>
    </div>
  );
}
