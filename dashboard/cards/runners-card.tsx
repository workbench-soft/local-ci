import Link from 'next/link';
import { formatAge } from '@/status/headline';
import type { OrgStatus } from '@/status/org-status';
import { formatDuration } from '@/status/durations';
import { kindNames } from '@/status/runner-kind';
import type { MachineRow } from '@/status/trends';
import type { LiveJob } from '@/status/placement';
import type { RunnerCountInfo } from '@/status/runner-count';
import { githubState, mergeRunners, pcState, type RunnerRow } from '@/status/runners';
import { kindOfRunner, type MachinePick } from '@/status/machine-filter';
import type { ThisPcStatus } from '@/status/this-pc';
import { RunnerCountForm } from './runner-count-form';

const stateWords = { stopped: 'Stopped', busy: 'Building', idle: 'Idle', offline: 'Offline' } as const;
const statePill = { stopped: 'danger', busy: 'going', idle: 'ok', offline: 'danger' } as const;

/** Every runner once, with what this PC and GitHub each say about it, and how each machine did in 14 days. */
export function RunnersCard({
  pc,
  org,
  jobs,
  count,
  now,
  machine = null,
  machines = [],
}: {
  pc: ThisPcStatus;
  org: OrgStatus;
  jobs: LiveJob[];
  count: RunnerCountInfo;
  now: number;
  machine?: MachinePick | null;
  machines?: MachineRow[];
}) {
  const githubRunners = org.ok ? org.runners : null;
  const rows = mergeRunners(pc.supported ? pc.runners : [], githubRunners).filter(
    (row) => !machine || kindOfRunner(row.here !== null, row.github) === machine,
  );
  return (
    <section className="card" aria-labelledby="runners-title">
      <div className="card-head">
        <h2 id="runners-title">Runners</h2>
      </div>
      {pc.supported && <RunnerCountForm installed={pc.runners.length} info={count} />}
      {rows.length ? (
        <ul className="rows">
          {rows.map((row) => (
            <RunnerItem
              key={row.name}
              row={row}
              job={jobs.find((job) => job.place !== 'waiting' && job.runnerName === row.name)}
              listed={githubRunners !== null}
              now={now}
            />
          ))}
        </ul>
      ) : machine ? (
        <p className="empty-line muted small">
          No runner of this machine is listed. GitHub and Blacksmith lend one per job.
        </p>
      ) : (
        <p className="banner danger small">
          No runner is installed. Run {pc.supported ? 'runner\\install.ps1' : 'runner/install.sh'}.
        </p>
      )}
      {!pc.supported && (
        <p className="muted small">
          The checks of this PC&apos;s runners need Windows, so the card shows GitHub&apos;s view only.
        </p>
      )}
      {machines.length > 0 && (
        <div className="machine-stats table-overflow" role="region" aria-label="Machine statistics" tabIndex={0}>
          <h3>Each machine, last 14 days</h3>
          <table>
            <thead>
              <tr>
                <th>Machine</th>
                <th className="num">Runs</th>
                <th>Failed</th>
                <th className="num">Build</th>
                <th className="num">Wait</th>
              </tr>
            </thead>
            <tbody>
              {machines.map((row) => {
                const share = row.runs ? row.failed / row.runs : 0;
                return (
                  <tr key={row.kind}>
                    <td>
                      <span className={`machine ${row.kind}`}>{kindNames[row.kind]}</span>
                    </td>
                    <td className="num">{row.runs}</td>
                    <td>
                      <span className="share">
                        <span className={`meter thin${share >= 0.25 ? ' warn' : ''}`} aria-hidden>
                          <span style={{ width: `${Math.round(share * 100)}%` }} />
                        </span>
                        {Math.round(share * 100)}%
                      </span>
                    </td>
                    <td className="num">{row.build === null ? '–' : formatDuration(row.build)}</td>
                    <td className="num">{row.wait === null ? '–' : formatDuration(row.wait)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <Link className="small" href="/?tab=trends">
            See the trend of each day
          </Link>
        </div>
      )}
      {!org.ok && <p className="banner danger small">GitHub: {org.error}</p>}
      {org.ok && org.runners === null && (
        <p className="banner danger small">GitHub: {org.runnersError}. Listing runners needs a token with admin:org.</p>
      )}
    </section>
  );
}

function RunnerItem({
  row: { name, here, github, hint },
  job,
  listed,
  now,
}: {
  row: RunnerRow;
  job: LiveJob | undefined;
  listed: boolean;
  now: number;
}) {
  const state = here ? pcState(here) : github ? githubState(github) : 'offline';
  return (
    <li className="runner">
      <div className="runner-head">
        <strong>{name}</strong>
        <span className={`pill ${statePill[state]}`}>{stateWords[state]}</span>
        <span className="muted small">{here ? 'this PC' : 'another machine'}</span>
      </div>
      <div className="small">
        {job ? (
          <>
            <a href={job.url} target="_blank" rel="noreferrer">
              {job.repo} · {job.workflow}
            </a>
            <span className="muted">, started {formatAge(job.since, now)}</span>
          </>
        ) : (
          <span className="muted">
            {github?.busy || here?.worker
              ? 'Builds a job the page has yet to read'
              : here?.lastJobAt
                ? `Last job ${formatAge(here.lastJobAt, now)}`
                : 'No job yet'}
          </span>
        )}
      </div>
      {hint && <p className="banner warn small">{hint}</p>}
      <details className="fold small">
        <summary>Details</summary>
        <dl className="facts">
          {here && (
            <>
              <dt>Boot task</dt>
              <dd>{here.task ?? 'missing'}</dd>
              <dt>On this PC</dt>
              <dd>{pcState(here)}</dd>
            </>
          )}
          <dt>On GitHub</dt>
          <dd>{github ? githubState(github) : listed ? 'not registered' : 'unknown'}</dd>
          {github && github.labels.length > 0 && (
            <>
              <dt>Labels</dt>
              <dd>{github.labels.join(', ')}</dd>
            </>
          )}
        </dl>
      </details>
    </li>
  );
}
