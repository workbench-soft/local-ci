import { formatAge } from '@/status/headline';
import type { LiveJob } from '@/status/placement';
import { kindNames } from '@/status/runner-kind';
import { Icon, placeIcons } from './icons';
import { JobProgress } from './job-progress';
import { RunControls } from './run-controls';

const labelWords = (labels: string[]) => labels.filter((label) => label !== 'self-hosted').join(', ');

export function LiveJobRow({ job, now }: { job: LiveJob; now: number }) {
  const { icon, hint } = placeIcons[job.place];
  const labels = labelWords(job.labels);
  const where =
    job.place === 'waiting'
      ? `Waits for ${kindNames[job.kind]}${labels ? `, ${labels}` : ''}`
      : job.place === 'local'
        ? `This PC · ${job.runnerName}`
        : kindNames[job.kind];
  return (
    <li className={`job ${job.place}`}>
      <div className="job-main">
        <div className="job-title">
          <a href={job.url} target="_blank" rel="noreferrer">
            {job.repo}
          </a>
          <span className="muted">
            {job.workflow}
            {job.name && job.name.toLowerCase() !== job.workflow.toLowerCase() && ` · ${job.name}`}
          </span>
        </div>
        <div className="job-meta small">
          <span className={`pill ${job.place === 'waiting' ? 'warn' : 'going'}`} title={hint}>
            <Icon name={icon} />
            {where}
          </span>
          <span className="muted">
            {job.place === 'waiting' ? 'Queued' : 'Started'} {formatAge(job.since, now)}
          </span>
        </div>
        {job.place !== 'waiting' && <JobProgress job={job} now={now} />}
      </div>
      <RunControls repo={job.repo} runId={job.runId} active label={`the ${job.repo} / ${job.workflow} run`} />
    </li>
  );
}
