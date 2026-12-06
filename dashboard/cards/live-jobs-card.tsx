import { placeOrder, type LiveJob, type RunnerSlot } from '@/status/placement';
import { Icon } from './icons';
import { LiveJobRow } from './live-job-row';
import { RunnerChips } from './runner-chips';

/** What builds right now, on this PC first, then in the cloud, then the GitHub queue. The runners of this PC follow. */
export function LiveJobsCard({
  jobs,
  slots,
  now,
  title = 'Running now',
  showSlots = true,
}: {
  jobs: LiveJob[];
  slots: RunnerSlot[];
  now: number;
  title?: string;
  showSlots?: boolean;
}) {
  // Builds first, then the queue, so the queue reads as what comes next.
  const rank = (job: LiveJob) => (job.place === 'waiting' ? 9 : placeOrder[job.place]);
  const order = jobs.toSorted((a, b) => rank(a) - rank(b) || a.since.localeCompare(b.since));
  const count = (place: LiveJob['place']) => jobs.filter((job) => job.place === place).length;
  const summary = [
    count('local') && `${count('local')} on this PC`,
    count('elsewhere') && `${count('elsewhere')} in the cloud`,
    count('waiting') && `${count('waiting')} waiting`,
  ].filter(Boolean);
  const titleId =
    title === 'Building on this PC'
      ? 'local-builds-title'
      : title === 'Other runners'
        ? 'other-builds-title'
        : 'running-title';
  const empty =
    title === 'Building on this PC'
      ? 'Nothing is building on this PC.'
      : title === 'Other runners'
        ? 'No builds on other runners.'
        : 'Nothing builds right now.';
  return (
    <section className="card" aria-labelledby={titleId}>
      <div className="card-head">
        <h2 id={titleId}>{title}</h2>
        <span className="muted small">{summary.length ? summary.join(' · ') : 'Nothing builds'}</span>
      </div>
      {order.length ? (
        <ul className="rows">
          {order.map((job) => (
            <LiveJobRow key={job.key} job={job} now={now} />
          ))}
        </ul>
      ) : (
        <div className="empty">
          <Icon name="inbox" />
          <p>
            <strong>{empty}</strong>{' '}
            <span className="muted">New jobs appear here with their runner, current step and estimated time left.</span>
          </p>
        </div>
      )}
      {showSlots && <RunnerChips slots={slots} />}
    </section>
  );
}
