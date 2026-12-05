import { formatDuration, type JobTiming, type StepTiming } from '@/status/durations';
import { toneOfRun } from '@/status/headline';
import { resultOf } from './icons';

export function TimingJobs({ jobs }: { jobs: JobTiming[] }) {
  const longest = Math.max(1, ...jobs.flatMap((job) => job.steps.map((step) => step.ms ?? 0)));
  return (
    <div className="timings">
      {jobs.map((job) => (
        <div key={job.url} className="timing-job">
          <div className="timing-head">
            <a href={job.url} target="_blank" rel="noreferrer">
              {job.name}
            </a>
            <TimeText item={job} />
          </div>
          <ol className="timing-steps">
            {job.steps.map((step, index) => (
              <li key={`${index}-${step.name}`}>
                <span className="timing-name">
                  {step.name}
                  {/* The bar tells a failed step by its color alone, so a screen reader gets the word. */}
                  <span className="sr-only">, {resultOf(step.status, step.conclusion).text}</span>
                </span>
                <span className="timing-bar">
                  <span className={toneOfRun(step)} style={{ width: `${((step.ms ?? 0) / longest) * 100}%` }} />
                </span>
                <TimeText item={step} />
              </li>
            ))}
          </ol>
        </div>
      ))}
    </div>
  );
}

function TimeText({ item }: { item: StepTiming }) {
  if (item.conclusion === 'skipped')
    return (
      <span className="timing-time muted" title="No need to run it this time">
        not needed
      </span>
    );
  return <span className="timing-time muted">{item.ms === null ? 'waits' : formatDuration(item.ms)}</span>;
}
