# CI trends

## One-pager

- **What** a Trends tab on the status page at `http://localhost:4280/?tab=trends`
  shows charts of the org's CI: runs a day by result, build time, the wait for a
  runner, the failing steps and each machine's share.
- **Free** the page reads the GitHub API with the token it already has and keeps
  the history in `dashboard/run-history.json` on this PC. No account, no
  service, no extra install.
- **History** the first start reads 90 days of runs. Every 10 minutes the page
  adds the runs of the last 3 days. The file keeps 90 days.
- **Jobs** the jobs of each run tell the machine and the failed step. The page
  reads them for runs of the last 14 days, at most 120 runs per refresh.
- **Filter** the person picks a repo and 7, 30 or 90 days.
- **In the cards** each release, site, run and machine also shows its own
  numbers where it sits, with a link to the Trends tab.

## What it does for the person

The person sees whether CI gets slower, fails more or waits longer for a
runner, and which repo or step causes it. The page needs no new login, and
the data stays on the PC.

## User flows

1. The person opens the status page and presses Trends.
2. The tiles show the runs, the share that failed, the median build time and
   the median wait for a runner, each against the period before.
3. The charts show each day: runs by result, then the build time and the
   wait, each as the median and the slowest tenth (p90).
4. A hover over a day shows its numbers.
5. The tables list each workflow, each machine and the steps that fail most.
   A failed step links its last failed run.
6. The person picks a repo or a period, and the page shows only that.
7. On the Releases and Status tabs, each app, site, run and machine shows a
   line with its own numbers. The line links to the Trends tab of its repo.

## How it works: modules, files, data

- **`status/run-history-runs.ts`** reads the finished runs of each org repo with
  `GET /repos/{repo}/actions/runs?created=<from>..<to>`, 100 a page, a week
  at a time. GitHub answers 1000 runs at most, so a full week splits in two. A run keeps
  its id, attempt, repo, workflow, branch, event, result, created, started
  and ended times. A rerun replaces the earlier attempt.
- **Jobs** `status/run-history-jobs.ts` enriches the runs. `GET /repos/{repo}/actions/runs/{id}/jobs` gives each run its
  machines, through `kindsOfRun` of `status/runner-kind.ts`, the first failed
  job and step, and the time until the first job started.
- **`status/run-history-file.ts`** keeps the runs in `run-history.json`,
  written to a temp file and renamed. `RUN_HISTORY_FILE` in `.env.local`
  picks another file.
- **Refresh** `status/run-history.ts` owns refresh state and persistence. The built server refreshes at start and every 10 minutes, from
  `instrumentation.ts`. A page load in dev refreshes when the data is older
  than 10 minutes. One refresh runs at a time.
- **`status/trends.ts`** turns the runs into the numbers the tab shows. Days
  follow the PC's local calendar, including 23- and 25-hour days. The build time counts successful runs only,
  since a failure stops early.
- **Wait** the time from the push, or from the rerun, to its first job's start.
- **`cards/trends/`** the tab's tiles, charts and tables, drawn as SVG on the
  server. A hover shows the day through the SVG `title`.

## Limits

- **Org repos** the same repos the status page reads, up to 100.
- **Jobs** runs older than 14 days at the first start get no machine and no
  failed step. Their charts of results and build time still count them.
- **Purge** a run deleted on GitHub stays in the history.
- **Rate** a refresh costs about 1 call per repo plus up to 120 job calls.
  The first start reads 13 weeks per repo, about 600 calls.
- **Fill** the jobs of 14 days, about 3000 runs, take some hours to read, so
  the Wait chart and the Machines table fill in over that time.

## Changes

### 2026-11-13 Charts of errors, build time and runner wait on a Trends tab

- **Why** the person wants charts of CI errors, build speed and other
  observability, for free. Grafana Cloud needs an account and a push of the
  data, so the page draws the charts itself from the API it already calls.
- **Changes**
  - **`status/run-history.ts`, `status/run-history-file.ts`** the history
    and its file.
  - **`status/trends.ts`** the numbers, with tests.
  - **`cards/trends/`** the tab.
  - **`app/page.tsx`** the Trends tab link and view.
  - **`instrumentation.ts`** the refresh every 10 minutes.
  - **`demo/fake-github.ts`** a made up history for the screenshot.
- **Steps**
  1. This spec.
  2. The history, the numbers and their tests.
  3. The tab.
  4. Docs and the screenshot.
- **Docs** `README.md`, `docs/features.md`, `docs/architecture.md`,
  `docs/user-flows.md`, `CHANGELOG.md`.

### 2026-11-13 Each metric also in the card it belongs to

- **Why** the person asked to put the metrics where they are needed, so a
  glance at a card shows how its subject does over time.
- **Changes**
  - **`status/run-stats.ts`** the runs, failures and build times of each
    workflow over 30 days, and the fail rate of the last 7 days.
  - **`cards/trends/stats-line.tsx`** one muted line with those numbers and a
    link to the Trends tab for the repo.
  - **Releases tab** each app shows the stats of its release workflow.
  - **Sites card** each site shows the stats of its deploy workflow.
  - **Latest runs** the Took cell says the usual time of the workflow, and
    marks a run slower than its p90.
  - **Runners card** a line per machine: runs, failed share, build and wait
    over 14 days.
  - **Trends tab link** shows the fail rate of the last 7 days. Count
    outcomes directly, without sorting durations; see [status page changes](ci-status-page.md).
  - **`app/page.tsx`** reads the history on each tab.
- **Docs** `README.md`, `docs/features.md`, `CHANGELOG.md`.

### 2026-12-06 Sort workflow build times once

- **Why** the workflow cards count each outcome twice and sort the same build
  durations twice for the median and p90.
- **Changes** collect outcome counts and successful build times in one pass,
  sort the collected times once and keep the existing nearest-rank results.
  Preserve cancellation counts, missing timings and group order.
- **Acceptance** compare unsorted durations, mixed results, missing timings
  and groups with no successful runs. Measure the same synthetic history
  before and after the change.
- **Docs** update the feature guide and changelog. No UI strings change.

### 2026-12-06 Group Trends history without copying growing arrays

- **Why** grouping runs by workflow, runner and failed step copies the entire
  group for each new run. Large groups incur quadratic copying.
- **Changes** append to private group arrays in place, preserving insertion
  order and the original runs. Split the existing Trends calculation into
  metrics, rows and grouping modules without changing its public exports.
- **Acceptance** compare grouping order, duplicates, empty input and Trends
  results for mixed outcomes and runner kinds. Measure the same history
  before and after grouping. No UI strings or data formats change.
- **Docs** update the feature guide and changelog.

### 2026-12-06 Index Trends runs by day in one pass

- **Why** the 90-day view parses each run's creation date again for every
  day, even though a run belongs to one day on the PC's clock.
- **Changes** index the current period by day and collect previous-period
  runs in the same pass. Keep the current day keys, run order, empty days,
  coverage rule, repo filter and local time zone semantics.
- **Acceptance** compare day and period membership, including empty periods,
  skipped outcomes, repo filtering and days with multiple runs. Measure the
  same 90-day synthetic histories before and after indexing.
- **Docs** update the feature guide and changelog. No UI strings change.

### 2026-12-07 Sort Trends spread once

- **Why** daily build and wait charts and workflow rows sort the same values
  twice for their median and p90.
- **Changes** compute both nearest ranks from one sorted copy. Preserve the
  public single-percentile function, rank clamping, and input order.
- **Acceptance** compare empty, singleton, unsorted and repeated values,
  check the input is unchanged, and benchmark identical deterministic inputs.
- **Docs** update the feature guide and changelog. No UI strings change.

### 2026-12-07 Parse history dates once per refresh

- **Why** sorting kept runs parses their creation dates for every comparison.
- **Changes** parse once per deduplicated run, discard expired or invalid dates,
  and sort retained runs by the numeric date. Preserve newest-first order,
  stable ties, retry replacement and cached job details.
- **Acceptance** compare ordered and mixed histories, date boundaries, invalid
  dates, equal timestamps and retry semantics against the previous behavior.
- **Docs** update the feature guide and changelog. No UI strings change.

### 2026-12-07 Calculate only the machine rows for the status page

- **Why** the status page calculates the full 14-day Trends report merely
  to use its machine rows.
- **Changes** share the local-day key calculation and compute only machine
  rows when the card needs them. Preserve outcome filtering, period
  membership, runner counts, ordering and timings.
- **Acceptance** compare machine rows with the full Trends calculation
  across time zones, mixed outcomes, missing jobs and empty histories.
  Measure identical synthetic histories before and after the change.
- **Docs** update the feature guide and changelog. No UI strings change.

### 2026-12-07 Accumulate machine statistics directly

- **Why** the machine table allocates a pair for each run and machine, then
  scans the grouped runs repeatedly and parses build times for each machine.
- **Changes** collect counts and timing samples directly by machine in one
  pass. Preserve duplicate kind counts, missing timings and stable row order.
- **Acceptance** compare mixed outcomes, multiple machine kinds, duplicate
  kinds, missing jobs, tied counts and input immutability. Measure identical
  histories before and after the change.
- **Docs** update the feature guide and changelog. No UI strings change.

### 2026-12-08 Keep calendar days across clock changes

- **Why** subtracting 24 hours can repeat or omit a date when daylight saving changes.
- **Acceptance** current and previous periods contain consecutive, distinct local dates.
  Chart totals and machine rows agree across both clock changes.
- **Docs** features and changelog.

### 2026-12-08 Verify comparison periods across clock changes

- **Acceptance** the previous period spans each Sydney daylight saving change without losing or repeating a day. Comparison appears only when history covers the first local midnight of that period, including an exact-boundary timestamp.
- **Tests** exercise distinct previous-day runs and a one-millisecond coverage gap through `computeTrends`. No runtime behaviour or UI changes.
- **Docs** changelog.

### 2026-12-08 Recover from malformed saved history

- **Why** valid JSON can still contain a malformed run or job summary. The
  refresh then fails instead of rebuilding the local history.
- **Acceptance** a missing file, invalid JSON or malformed history record
  starts an empty history with no backfill marker. Valid saved runs and job
  summaries round-trip unchanged, including absent job details.
- **Tests** use a temporary history file; no live GitHub requests or data.
- **Docs** README, features, architecture and changelog.

### 2026-12-08 Verify runner wait and failed-job evidence

- **Acceptance** a rerun preserves its original creation time and measures
  queue wait from the current attempt's start to the earliest valid job start,
  independent of API job order. Missing timestamps leave wait unknown.
- **Tests** exercise the first failure step and its job link, skipped jobs,
  repeated runner kinds and nonnegative wait. No runtime or UI changes.
- **Docs** changelog.

### 2026-12-14 Separate history refresh from GitHub queries

- **Why** the history module mixes refresh state, run pagination and job enrichment in one file.
- **Changes** move finished-run queries and job enrichment into separate modules. Keep refresh state and persistence in the original module.
- **Acceptance** preserve the public exports, query windows, retry behavior, job summaries and saved history format. Each source module stays within 100 lines.
- **Docs** architecture and changelog.
