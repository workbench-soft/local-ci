import { formatAge } from '@/status/headline';
import { placeOrder, type LiveJob, type RunnerSlot } from '@/status/placement';
import { kindNames } from '@/status/runner-kind';
import { Icon, placeIcons } from './icons';
import { JobProgress } from './job-progress';
import { RunControls } from './run-controls';

/** The labels a person reads: self-hosted says nothing, so it goes. */
const labelWords = (labels: string[]) => labels.filter((label) => label !== 'self-hosted').join(', ');

/** What builds right now, on this PC first, then in the cloud, then the GitHub queue. The runners of this PC follow. */
export function LiveJobsCard({ jobs, slots, now }: { jobs: LiveJob[]; slots: RunnerSlot[]; now: number }) {
  // Builds first, then the queue, so the queue reads as what comes next.
  const rank = (job: LiveJob) => (job.place === 'waiting' ? 9 : placeOrder[job.place]);
  const order = jobs.toSorted((a, b) => rank(a) - rank(b) || a.since.localeCompare(b.since));
  const count = (place: LiveJob['place']) => jobs.filter((job) => job.place === place).length;
  const summary = [
    count('local') && `${count('local')} on this PC`,
    count('elsewhere') && `${count('elsewhere')} in the cloud`,
    count('waiting') && `${count('waiting')} waiting`,
  ].filter(Boolean);
  const runners = slots.flatMap(({ runner, job }) => (runner ? [{ runner, building: Boolean(job) }] : []));
  return (
    <section className="card" aria-labelledby="running-title">
      <div className="card-head">
        <h2 id="running-title">Running now</h2>
        <span className="muted small">{summary.length ? summary.join(' · ') : 'Nothing builds'}</span>
      </div>
      {order.length ? (
        <ul className="rows">
          {order.map((job) => (
            <JobRow key={job.key} job={job} now={now} />
          ))}
        </ul>
      ) : (
        <div className="empty">
          <Icon name="inbox" />
          <p>
            <strong>Nothing builds right now.</strong>{' '}
            <span className="muted">
              A push to any repo shows up here within 15 s, with its step and the time left.
            </span>
          </p>
        </div>
      )}
      {runners.length > 0 && (
        <div className="runner-chips small">
          <span className="muted">Runners of this PC</span>
          {runners.map(({ runner, building }) => {
            const state = !runner.listener ? 'stopped' : building || runner.worker ? 'building' : 'idle';
            return (
              <span
                key={runner.folder}
                className={`pill ${state === 'stopped' ? 'danger' : state === 'building' ? 'going' : 'ok'}`}
                title={state === 'stopped' ? 'Needs a hand holds the restart command.' : undefined}
              >
                {runner.name ?? runner.folder} · {state}
              </span>
            );
          })}
        </div>
      )}
    </section>
  );
}

function JobRow({ job, now }: { job: LiveJob; now: number }) {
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
      <RunControls
        key={job.runId}
        repo={job.repo}
        runId={job.runId}
        active
        label={`the ${job.repo} / ${job.workflow} run`}
      />
    </li>
  );
}
