'use client';

import { Fragment, useState } from 'react';
import type { CancelEntry } from '@/status/cancel-log';
import { formatDuration } from '@/status/durations';
import { formatAge, toneOfRun } from '@/status/headline';
import type { RunFailure, WorkflowRun } from '@/status/org-status';
import { type Place, placeOrder } from '@/status/placement';
import type { Release } from '@/status/releases';
import { kindNames, type RunnerKind } from '@/status/runner-kind';
import { Icon, placeIcons, resultOf } from './icons';
import { PurgeAllButton } from './purge-all-button';
import { RunControls } from './run-controls';
import { RunTimings } from './run-timings';
import { CancelReason } from './cancel-reason';

export type RunRow = Omit<WorkflowRun, 'jobs' | 'updatedAt'> & {
  /** From the start of the run to its end, or up to now. Null while it waits in the queue. */
  tookMs: number | null;
  place: Place;
  release: Release | null;
  failure: RunFailure | null;
  /** The machines of its jobs: where it built, builds, or waits to build. */
  machines: RunnerKind[];
  cancellation?: CancelEntry | null;
  /** The median and the p90 of the workflow's successful runs over 30 days. */
  usual?: { medianMs: number | null; p90Ms: number | null } | null;
};

type SortKey = 'place' | 'machine' | 'repo' | 'workflow' | 'branch' | 'pr' | 'started' | 'took';

const rowLimit = 60;

type Filter = { text: string; hint?: string; test: (row: RunRow) => boolean };

const filters: Record<'all' | Exclude<Place, 'done'> | 'cloud' | 'failed' | 'passed', Filter> = {
  all: { text: 'All', test: () => true },
  local: { ...placeIcons.local, test: (row: RunRow) => row.place === 'local' },
  waiting: { ...placeIcons.waiting, test: (row: RunRow) => row.place === 'waiting' },
  elsewhere: { ...placeIcons.elsewhere, test: (row: RunRow) => row.place === 'elsewhere' },
  cloud: {
    text: 'Cloud',
    hint: 'Runs with a job on Oracle, Blacksmith or a GitHub runner.',
    test: (row: RunRow) => row.machines.some((kind) => kind !== 'pc'),
  },
  failed: { text: 'Failed', test: (row: RunRow) => toneOfRun(row) === 'bad' },
  passed: { text: 'Passed', test: (row: RunRow) => row.conclusion === 'success' },
};

type FilterKey = keyof typeof filters;

const machineText = (row: RunRow) => row.machines.map((kind) => kindNames[kind]).join(', ');

const newestFirst = (a: RunRow, b: RunRow) => Date.parse(b.createdAt) - Date.parse(a.createdAt);

// Each key sorts ascending. Ties go to the newest run.
const compareBy: Record<SortKey, (a: RunRow, b: RunRow) => number> = {
  place: (a, b) => placeOrder[a.place] - placeOrder[b.place],
  machine: (a, b) => machineText(a).localeCompare(machineText(b)),
  repo: (a, b) => a.repo.localeCompare(b.repo),
  workflow: (a, b) => a.workflow.localeCompare(b.workflow),
  branch: (a, b) => a.branch.localeCompare(b.branch),
  // Runs with no PR sort before every PR.
  pr: (a, b) => (a.pullRequests[0]?.number ?? -1) - (b.pullRequests[0]?.number ?? -1),
  started: (a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt),
  took: (a, b) => (a.tookMs ?? -1) - (b.tookMs ?? -1),
};

// Repo and workflow share a cell, and so do branch and PR, so the title of a run gets the room.
const headers: SortKey[][] = [['place'], ['machine'], ['repo', 'workflow'], ['branch', 'pr'], ['started'], ['took']];

const columns: { key: SortKey; text: string }[] = [
  { key: 'place', text: 'Result' },
  { key: 'machine', text: 'Machine' },
  { key: 'repo', text: 'Repo' },
  { key: 'workflow', text: 'Workflow' },
  { key: 'branch', text: 'Branch' },
  { key: 'pr', text: 'PR' },
  { key: 'started', text: 'Started' },
  { key: 'took', text: 'Took' },
];

export function LatestRunsTable({ runs, now }: { runs: RunRow[]; now: number }) {
  const [filter, setFilter] = useState<FilterKey>('all');
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<{ key: SortKey; descending: boolean }>({ key: 'place', descending: false });
  const [purging, setPurging] = useState<ReadonlySet<number>>(new Set());

  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  const matches = (row: RunRow) => {
    const text =
      `${machineText(row)} ${row.repo} ${row.workflow} ${row.title} ${row.branch} ${row.event} ${row.pullRequests.map((pr) => `#${pr.number}`).join(' ')} ${row.release?.tag ?? ''}`.toLowerCase();
    return words.every((word) => text.includes(word));
  };
  const direction = sort.descending ? -1 : 1;
  const shown = runs
    .filter((row) => filters[filter].test(row) && matches(row))
    .toSorted((a, b) => direction * compareBy[sort.key](a, b) || newestFirst(a, b));
  const rows = shown.slice(0, rowLimit);

  const sortBy = (key: SortKey) =>
    // Dates read best newest first and times longest first, so the first click sorts that way.
    setSort((current) =>
      current.key === key
        ? { key, descending: !current.descending }
        : { key, descending: key === 'started' || key === 'took' },
    );

  return (
    <section className="card" aria-labelledby="runs-title">
      <div className="card-head">
        <h2 id="runs-title">Latest runs</h2>
        <span className="muted small">the latest 5 of each repo, and each unfinished one</span>
      </div>
      <div className="toolbar">
        <div className="chips" role="group" aria-label="Filter runs">
          {(Object.keys(filters) as FilterKey[]).map((key) => (
            <button
              key={key}
              type="button"
              className="chip"
              title={filters[key].hint}
              aria-pressed={filter === key}
              onClick={() => setFilter(key)}
            >
              {filters[key].text}
              <span className="count">{runs.filter(filters[key].test).length}</span>
            </button>
          ))}
        </div>
        <input
          className="field"
          type="search"
          aria-label="Search runs"
          placeholder="Search machine, repo, workflow, branch, PR"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
        <PurgeAllButton runs={shown} loadedAt={runs} onPurging={setPurging} />
      </div>
      {rows.length > 0 && (
        <div className="table-scroll">
          <table className="runs">
            <thead>
              <tr>
                {headers.map((keys) => {
                  const sorted = keys.find((key) => key === sort.key);
                  return (
                    <th
                      key={keys.join()}
                      aria-sort={sorted ? (sort.descending ? 'descending' : 'ascending') : undefined}
                    >
                      {keys.map((key, index) => (
                        <Fragment key={key}>
                          {index > 0 && <span aria-hidden> · </span>}
                          <button type="button" className="sort" onClick={() => sortBy(key)}>
                            {columns.find((column) => column.key === key)?.text}
                            <span className="arrow" aria-hidden>
                              {sort.key === key ? (sort.descending ? '▼' : '▲') : ''}
                            </span>
                          </button>
                        </Fragment>
                      ))}
                    </th>
                  );
                })}
                <th>Release</th>
                <th>
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((run) => (
                <RunRowItem key={run.id} run={run} now={now} purging={purging.has(run.id)} />
              ))}
            </tbody>
          </table>
        </div>
      )}
      {shown.length > rowLimit && (
        <p className="muted small">
          {rowLimit} of {shown.length} runs shown. Narrow the filter to see the rest.
        </p>
      )}
      {!shown.length && (
        <div className="empty">
          <p>
            <strong>{runs.length ? 'No run matches.' : 'No run yet.'}</strong>{' '}
            <span className="muted">
              {runs.length
                ? 'Pick All, or clear the search.'
                : 'Each push to a repo of the org shows up here, with where it built and how long it took.'}
            </span>
          </p>
        </div>
      )}
    </section>
  );
}

function RunRowItem({ run, now, purging }: { run: RunRow; now: number; purging: boolean }) {
  const result = resultOf(run.status, run.conclusion);
  const place = run.place === 'done' ? null : placeIcons[run.place];
  const [open, setOpen] = useState(false);
  // A Purge of this row alone grays it too, until the next load drops it.
  const [purgingSelf, setPurgingSelf] = useState(false);
  const active = run.status !== 'completed';
  const gray = purging || purgingSelf;
  const rowClass = [run.place === 'local' && 'local-row', gray && 'purging-row'].filter(Boolean).join(' ');
  return (
    <Fragment>
      <tr className={rowClass || undefined} aria-busy={gray || undefined}>
        <td className="result-cell" data-label="Result">
          <span className={`pill ${pillOf[toneOfRun(run)]}`} title={result.hint}>
            <Icon name={result.icon} />
            {result.text}
          </span>
          {run.failure && (
            <a
              className="failed-step small"
              href={run.failure.url}
              target="_blank"
              rel="noreferrer"
              title="Open the log at the failed step"
            >
              at {run.failure.step ?? run.failure.job}
            </a>
          )}
          {place && (
            <div className="place muted small" title={place.hint}>
              {place.text}
            </div>
          )}
        </td>
        <td className="nowrap" data-label="Machine">
          {run.machines.map((kind) => (
            <span key={kind} className={`machine ${kind}`} title={machineHint(run, kind)}>
              {kindNames[kind]}
            </span>
          ))}
        </td>
        <td className="run-cell" data-label="Run">
          <strong>{run.repo}</strong>{' '}
          <a href={run.url} target="_blank" rel="noreferrer">
            {run.workflow}
          </a>
          <div className="muted small">{run.title}</div>
          {run.cancellation && (
            <div>
              <CancelReason entry={run.cancellation} />
            </div>
          )}
        </td>
        <td data-label="Branch">
          <a href={run.branchUrl} target="_blank" rel="noreferrer">
            {run.branch}
          </a>
          {run.pullRequests.map((pr) => (
            <a key={pr.number} className="pr-link" href={pr.url} target="_blank" rel="noreferrer">
              #{pr.number}
            </a>
          ))}
          <div className="muted small">{run.event}</div>
        </td>
        <td className="nowrap" data-label="Started">
          {formatAge(run.createdAt, now)}
        </td>
        <td data-label="Took" className="took-cell">
          <button
            type="button"
            className="took"
            aria-expanded={open}
            onClick={() => setOpen(!open)}
            title="Show the time of each job and step"
          >
            <span className="arrow" aria-hidden>
              {open ? '▼' : '▶'}
            </span>
            {run.tookMs === null ? 'in queue' : formatDuration(run.tookMs)}
          </button>
          {run.usual?.medianMs != null && (
            <div className="muted small" title="The median of the workflow's successful runs over 30 days">
              usually{' '}
              {run.usual.medianMs < 60_000
                ? formatDuration(run.usual.medianMs)
                : `${Math.round(run.usual.medianMs / 60_000)} min`}
              {run.status === 'completed' &&
                run.tookMs !== null &&
                run.usual.p90Ms != null &&
                run.tookMs > run.usual.p90Ms && <span className="slow-mark"> slower than 9 in 10</span>}
            </div>
          )}
        </td>
        <td data-label="Release">
          {run.release && (
            <a className="release-link" href={run.release.url} target="_blank" rel="noreferrer">
              <Icon name="package" />
              {run.release.name}
            </a>
          )}
        </td>
        <td className="actions-cell">
          {purging ? (
            <span className="muted small nowrap">Purging</span>
          ) : (
            <RunControls
              repo={run.repo}
              runId={run.id}
              active={active}
              status={run.status}
              conclusion={run.conclusion}
              label={`the ${run.repo} / ${run.workflow} run`}
              onPurging={setPurgingSelf}
            />
          )}
        </td>
      </tr>
      {open && (
        <tr className="timings-row">
          <td colSpan={headers.length + 2}>
            <RunTimings repo={run.repo} runId={run.id} active={active} now={now} />
          </td>
        </tr>
      )}
    </Fragment>
  );
}

/** The pill of each tone: green worked, accent builds, amber waits, red broke, gray ended with no result. */
const pillOf = { ok: 'ok', busy: 'going', warn: 'warn', bad: 'danger', muted: 'quiet' } as const;

function machineHint(run: RunRow, kind: RunnerKind): string {
  const verb = run.status === 'completed' ? 'built' : run.status === 'in_progress' ? 'builds' : 'waits to build';
  return `A job of this run ${verb} on ${kind === 'pc' ? 'a runner of this PC' : kindNames[kind]}.`;
}
