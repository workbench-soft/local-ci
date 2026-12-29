# CI status page

## One-pager

Show the runner and purpose of each live job on one screen.
Give a waiting release extra capacity without dispatching a second release.
Start with BOARD01 and follow with PRIORITY02.

## Delivery plan for 2026-12-29

Baseline a26633b groups jobs with missing details under other runners.
The current page mixes the GitHub queue with work that already has a machine.
The Apps launcher can already lend one Windows runner to a private repo.

- [x] **BOARD01** Show queued releases first. Split active tasks by actual
  runner name. Keep unknown assignments separate and fold the ordinary queue.
  Group by job so a single run can span machines. Show elapsed time and the
  current step. Keep the log link and Stop. Move Purge to history. Keep PRs,
  cloud controls and trends accessible through disclosure or a direct link.
  Use browser language and a saved choice for the board. Cover nine locales.
- [x] **PRIORITY02** From a release row select that exact run on current main.
  Use the existing Archon worker from the trusted workspace on Windows.
  Recheck repository, workflow, run ID, head and supported labels before
  lending capacity. Keep one selection, allow withdrawal, retry contention
  and report actual state. A new selection replaces the watch, not a job.
  Do not restart builds, cancel other runs or bypass gates. GitHub assigns
  the matching job. Track the release through publication or replacement.

**Verification** Exercise grouping, stale data, job identity, duplicate clicks,
unsupported jobs and worker contention with fixtures. Run the dashboard type,
design and browser checks. Test keyboard and narrow layouts. Verify main,
the release tag and the installed dashboard. Do not trigger a test publication.

**Continuation** BOARD01 passed 364 tests and all browser scenarios on branch
runner-board. PRIORITY02 passed 371 tests and a keyboard check with a test
worker on release-first. A live release was not triggered. An absent
worker or refused GitHub access must leave the original queue intact.

## Move pull requests to Archon

- [ ] **PRS02** Retire the My pull requests panel, author lookup and
  dashboard PR search once Archon serves My PRs under Code. Preserve links
  from each run to its PR, PR number search, branch and fork checks, runner
  assignment and release priority. Verify the board in both languages and
  check the installed page. The destination is tracked by PRS01 in
  workspace/specs/archon-pulls.md.

## What it does for the person

`http://localhost:4280` shows queued releases and deployments first.
Live jobs on this PC and on other machines show their runner names and
purpose. Unassigned jobs and missing data stay separate. The page starts
with Windows and opens at each logon.
Prioritize release requests temporary capacity for the selected main
release using the Archon worker. GitHub assigns a matching job.

## User flows

1. The person runs `.\dashboard\install.ps1` once.
2. The script builds the app. Then it registers a scheduled task that starts
   the app at boot.
3. The browser opens `http://localhost:4280` after the build and at each
   logon. The page refreshes every 15 seconds on its own.
4. Read the runner, job type, current step and elapsed time for each job.
   Expand the ordinary queue, pull requests or cloud controls when needed.
   Choose Prioritize release on an eligible Windows release. The board
   shows any wait for memory, capacity or GitHub assignment. Remove
   priority stops further requests without cancelling a run.
5. Stop is directly accessible beside every active build or PR pipeline.
   System details expands to show AutoHeal, runner diagnostics and the
   advanced sortable runs table, including Purge controls.
6. A run that published a release links to it in the Release column. Apps
   and sites live in Archon: a line under the tabs points to its Apps and
   Sites tabs.
7. A failed run names its failed job and step under the result, with a link
   to that job's log.
8. The branch of a run opens on GitHub, and so does its PR. The PR overview
   shows the latest run of each workflow, with pass/fail/running/queued states;
   failures and missing permissions are displayed without pretending success.

## How it works: modules, files, data

- **`dashboard/`** a Next.js app with one page, rendered on the server.
- **This PC** the page finds each runner folder of the org under
  `~/actions-runner`. For each runner it reads the boot task state. A live
  listener holds its newest `_diag/Runner_*.log` open, and a live worker its
  newest `_diag/Worker_*.log`. The page tries to open each log for read only.
  A refusal means the process runs. A worker means a job is running right now.
- **Why the logs** the boot task starts the runner without a login, so
  Windows hides its process path from the page. The path is the only link
  from a process to its folder.
- **Org runners** `GET /orgs/workbench-soft/actions/runners` gives each runner
  online or offline, busy or idle, with its labels. `GET /search/issues` lists
  the authenticated author's open PRs. A `LOCALCI_PR_AUTHOR` setting in
  `dashboard/.env.local` MAY pin the author for a headless Windows service;
  without it the existing authenticated GitHub login is used.
- **Runners card** is under collapsed System details. A row joins both
  sources by runner name and explains mismatches. The default view contains
  only local builds, other runners/queue, and My pull requests.
- **Runs** `GET /repos/{repo}/actions/runs?per_page=30` gives the latest
  runs of each org repo. The page keeps the latest 5 and every unfinished
  one. `GET /repos/{repo}/actions/runs/{id}/jobs` gives the jobs of each
  unfinished run, with the runner name of each job.
- **Place** a job is local when its runner name matches the `agentName` in a
  runner folder's `.runner` file. A started job on another runner is
  elsewhere, and a job without a runner waits on GitHub. Local runs go on top
  of the table, then the waiting ones.
- **Open at logon** a shortcut in the Startup folder runs `open.ps1`. The
  script waits for the port, then opens the page through `explorer.exe`.
- **Token** `GITHUB_TOKEN` comes from `dashboard/.env.local`, which the install
  script writes from `gh auth token`. The task runs at boot without a
  password, so the gh login in the Windows credential store is out of its
  reach.
- **Cache** the page keeps GitHub answers in memory for 20 seconds, the
  selected author's open PR list for 20 seconds and detected login for five
  minutes. The background sweep never performs an authored PR search. Several open tabs then share
  requests rather than repeatedly spawning the GitHub CLI.
- **`dashboard/install.ps1`** installs the packages and builds. Then it writes
  `.env.local` and registers the `local-ci dashboard` task at boot.
- **Port** `4280`, on `127.0.0.1` only. `DASHBOARD_PORT` picks another one.
- **Stop and Purge** server actions in `status/run-actions.ts`. Stop calls
  `POST /repos/{repo}/actions/runs/{id}/force-cancel`, which also stops steps
  with `if: always()`, so the runner is free at once. The button shows
  Stopping until `runFinished` reads the run as completed, then Stopped.
  Purge calls `force-cancel` too. It then waits up to 60 seconds
  for the run to finish and calls `DELETE /repos/{repo}/actions/runs/{id}`.
  Each action drops the 20 second cache, so the next render shows the change.
- **Releases** the app repos are private, so each release goes to the public
  `workbench-soft/workbench-soft.github.io` repo with the tag
  `<repo>-v<version>`. `GET /repos/{public}/releases` gives them. A run owns
  the release of its repo created between its start and its last update.
  Of several such runs, the one whose last update came nearest owns it.
- **Failed check matching** the sweep indexes the newest check attempt by repo,
  workflow, branch and commit, retaining only failed checks. Each release uses
  one exact lookup; an older failure cannot override a newer successful check.
- **Failed step** for a failed run the page reads its jobs and names the
  first failed job and step.
- **PR and branch** `pull_requests` of a run gives its PR numbers. GitHub
  leaves out PRs from forks and pushes to the default branch.
- **Release states** `status/latest-releases.ts` gives each app the state of
  its release pipeline. The pipeline is the workflow that owns the app's
  latest release, known from the run `status/releases.ts` pairs it with, and
  the runs of the repo on `main` newer than it. Runs of another app's
  release pipeline in the same repo stay out, so a desktop release doesn't
  read as a phone release. The newest run of the pipeline decides: unfinished
  means building or queued, a failure means errored, a cancelled run means
  cancelled with the reason, a skipped Release run means the gate held it
  while a PR was open, a success means released. A skipped Release run over a
  failed Checks run means errored. The app list comes from the org repos with
  a run of one workflow after another, so an app shows before its first
  release.
- **Cancel reasons** `status/cancel-log.ts` appends each force cancel, from
  the sweep or from Stop and Purge, to `dashboard/cancel-reasons.jsonl`:
  repo, run id, the words and the time. The card reads the file and pairs the
  lines with runs by id. `CANCEL_REASONS_FILE` in `.env.local` picks another
  file. The append-only file keeps earlier records across restarts. Both tabs
  show linked causes and request outcomes. Policy: [build cancellation](build-cancellation.md).

## Limits

- **Release evidence** a successful `workflow_run` publisher which skipped
  publication MUST NOT hide an earlier failed build in Needs a hand.
  Retain the latest failed pipeline and each trigger's latest main run when
  selecting dashboard data. A wrapper clears a failure only after an actual
  publish or deploy step succeeds for that failed revision and branch.
  A different revision's wrapper cannot conceal a newer failed commit.
  A cancelled callback leaves the original failure visible. A callback's
  target MUST come from its explicit SHA-bearing title, not GitHub's current
  main head. Unknown callback targets MUST NOT establish recovery.
  LocalCI's `Recheck Checks and publish the release` step counts as
  publication only when both the job and the exact step succeed. A skipped
  gate or a check-only step does not count.

- **Windows only** the this PC checks read Windows tools. On a Mac the
  Runners card shows the GitHub side only and says the checks are skipped.
- **Token** GitHub data shows only while the token in `.env.local` works.
  After a new gh login, run the install script again.
- **Repos** up to 100 org repos, with 5 runs each.
- **Whole runs** GitHub cancels a run, not a single job. Stop on a job in the
  Now card stops its whole run.
- **Token scope** Stop and Purge need write access to Actions. The `repo`
  scope of a gh login gives it.
- **Last 3** the public repo keeps 3 releases per app, so older runs lose
  their release link.

## Changes

### 2025-10-29 A web page with the CI status that starts with Windows

- **Why** the person wants to see at a glance whether the runner is up and
  what it builds, without opening GitHub.
- **Changes** a new `dashboard/` app with its `install.ps1`. README, docs and
  TODO each get a section on the page.
- **Steps**
  1. This spec.
  2. The Next.js app.
  3. The install script and the boot task.
  4. Docs.
- **Docs** `README.md`, `docs/architecture.md`, `docs/user-flows.md`,
  `docs/features.md`.

### 2025-10-29 A row per runner of this PC

- **Why** `runner/install.ps1` now installs several runners, see
  `specs/ci-runner.md`.
- **Changes** `status/this-pc.ts` reads every runner folder.
  `cards/this-pc-card.tsx` shows a row per runner. The headline says how many
  runners are down.
- **Docs** `docs/features.md`, `docs/architecture.md`.

### 2025-10-29 Local jobs first, sorting, a filter, icons, and the page opens on its own

- **Why** the person wants to see at once what builds on this PC and what
  waits on GitHub. The runs list needs sorting and a filter. The page should
  open in the browser after the install build and at each logon.
- **Changes**
  - **`status/org-status.ts`** reads the jobs of each unfinished run, with the
    runner that took each job.
  - **`status/placement.ts`** sorts each run into one place: on this PC, on
    another runner, waiting on GitHub, or done. A job counts as local when its
    runner name matches a runner folder of this PC.
  - **`cards/local-jobs-card.tsx`** a card on top with the jobs that run on
    this PC, and a card with the jobs that wait for a runner on GitHub.
  - **`cards/latest-runs-table.tsx`** a client table: a filter by place and
    result, a text search, and sorting by a click on a column head.
  - **`cards/icons.tsx`** an icon per result and per place.
  - **`dashboard/open.ps1`** waits for the page to answer, then opens it in the
    default browser. `install.ps1` runs it at the end and puts a shortcut to it
    in the Startup folder, so it runs at each logon.
- **Steps**
  1. This spec.
  2. Jobs and the place of each run.
  3. The cards, the table and the icons.
  4. The page opens after install and at logon.
  5. Docs and changelog.
- **Docs** `README.md`, `docs/features.md`, `docs/user-flows.md`,
  `docs/architecture.md`, `CHANGELOG.md`.

### 2025-10-29 An icon for the page and its shortcut

- **Why** the browser tab and the Startup shortcut show a blank default icon.
- **Changes**
  - **`app/icon.svg`** a blue rounded square with a white loop arrow around a
    green play sign: a build that runs again and again. Next serves it as the
    favicon.
  - **`dashboard/icon.ico`** the same icon at 16, 24, 32, 48 and 256 px.
    `install.ps1` sets it on the `local-ci dashboard.lnk` shortcut.
- **Steps**
  1. This spec.
  2. The icon, the favicon and the shortcut.
  3. Docs and changelog.
- **Docs** `docs/features.md`, `CHANGELOG.md`.

### 2025-10-29 Stop and purge runs from the page

- **Why** the person wants to kill a stuck or unwanted run from the page,
  including a full purge, without opening GitHub.
- **Changes**
  - **`status/org-status.ts`** a shared GitHub call for any method, and a way
    to drop the cache.
  - **`status/run-actions.ts`** server actions: Stop cancels a run. Purge,
    in `status/purge.ts`,
    force cancels it, waits for it to finish, then deletes it.
  - **`cards/run-controls.tsx`** Stop and Purge buttons. Purge asks to
    confirm first. An error shows next to the buttons.
  - **`cards/latest-runs-table.tsx`** the buttons on each run. A finished run
    gets Purge only.
  - **`cards/live-jobs-card.tsx`** the buttons on each job, for its run.
- **Steps**
  1. This spec.
  2. The GitHub calls and the server actions.
  3. The buttons.
  4. Docs and changelog.
- **Docs** `README.md`, `docs/features.md`, `docs/user-flows.md`,
  `docs/architecture.md`, `CHANGELOG.md`.

### 2025-10-29 Every runner of this PC in the Now card

- **Why** the person wants all runners of this PC at the top, idle ones too,
  without scrolling to the This PC card.
- **Changes**
  - **`status/placement.ts`** `runnerSlots` pairs each runner of this PC with
    the job it builds. A local job whose runner has no folder here gets a row
    of its own.
  - **`cards/live-jobs-card.tsx`** the On this PC column shows a row per
    runner: its name, a dot, and its job, or idle, or stopped. The count reads
    busy runners out of all runners.
- **Steps**
  1. This spec.
  2. The runner rows.
  3. Docs and changelog.
- **Docs** `docs/features.md`, `CHANGELOG.md`.

### 2026-10-29 A START file in the repo root

- **Why** the person wants one file in the repo root to double click. It
  starts the runners and the page, then opens the page in the browser.
- **Changes**
  - **`START.cmd`** in the repo root, upper case like `README.md`, so it is
    easy to spot. It runs `windows/start.ps1` and keeps the window open on an
    error.
  - **`windows/start.ps1`** starts each `GitHub Actions runner (...)` task and
    the `local-ci dashboard` task that isn't running. Windows refuses? It asks
    once for admin rights and tries again. No page task yet? It runs
    `dashboard/install.ps1`. No runner task? It names `runner/install.ps1`.
    Then it opens the page through `dashboard/open.ps1`.
- **Limits** Windows only. The tasks must exist, so a new PC runs the install
  scripts first.
- **Steps**
  1. This spec.
  2. `START.cmd` and `windows/start.ps1`.
  3. Docs and changelog.
- **Docs** `README.md`, `docs/features.md`, `docs/user-flows.md`,
  `docs/architecture.md`, `CHANGELOG.md`.

### 2025-10-29 A release column with an Install button, the failed step, PR and branch links

- **Why** the person wants to open the release a run made and put it on an
  Android phone over adb in one click, from a column of its own. Errors, of
  the install and of a failed run, should be easy to see. The branch and its
  PR should open from the row.
- **Changes**
  - **`status/releases.ts`** reads the releases of the public repo and pairs
    each with the run that made it.
  - **`status/install-apk.ts`** a server action: download the APK, run
    `adb install -r`, return adb's output on failure.
  - **`status/org-status.ts`** reads the jobs of failed runs too, with their
    steps, and the releases. Each run gets its branch link and the links of
    its PRs from `pull_requests`.
  - **`cards/latest-runs-table.tsx`** a Release column with the link and an
    Install button. A failed run names its failed job and step. The branch
    is a link, with a PR link beside the event.
  - **`cards/install-button.tsx`** the button, its progress and its error.
- **Steps**
  1. This spec.
  2. Releases, the install action and the failed step.
  3. The column and the button.
  4. Docs and changelog.
- **Docs** `README.md`, `docs/features.md`, `docs/user-flows.md`,
  `docs/architecture.md`, `CHANGELOG.md`.

### 2025-10-29 One Runners card in place of This PC and Runners of the org

- **Why** the person saw two runner cards and couldn't tell them apart. This
  PC read the runner folders, Runners of workbench-soft read GitHub, and the
  page said neither.
- **Changes**
  - **`status/runners.ts`** `mergeRunners` joins the runners of this PC and
    the org runners from GitHub by name. Each row gets its place, this PC or
    another machine, its state on each side, and a hint when the two sides
    disagree.
  - **`cards/runners-card.tsx`** one Runners card. A row per runner: a dot,
    the name, `this PC: ...` and `GitHub: ...`, the labels, the boot task and
    the last job. A row with a hint gets a warning style.
  - **`cards/this-pc-card.tsx`**, **`cards/org-runners-card.tsx`** removed.
- **Hints**
  - Runs here, GitHub sees it offline: the process is alive, check the
    network or register the runner again.
  - Folder here, GitHub has no runner with that name: register it again.
  - Stopped here, GitHub sees it online: it runs outside its boot task, so
    the log check misses it, or a runner with this name runs on another
    machine. The first case showed up on the live page.
  - Stopped here, offline on GitHub: start it with `START.cmd`.
- **Steps**
  1. This spec.
  2. `mergeRunners` with its tests.
  3. The Runners card.
  4. Docs and changelog.
- **Docs** `docs/features.md`, `docs/architecture.md`, `CHANGELOG.md`.

### 2025-10-29 A new run kills the older runs of its workflow and branch

- **Why** the queue fills with runs of commits that a newer push already
  replaced, and with PR runs of PRs already merged. They take runners and
  build for nothing.
- **Changes**
  - **`status/superseded.ts`** picks the unfinished runs to kill: a newer
    run of the same repo, workflow, branch and event replaced them, or they
    check a PR that is merged or closed. Other workflows of the same push
    stay, since each builds a different thing. Main and open PRs keep
    building. Release and deploy workflows run on main only.
  - **`status/cancel-superseded.ts`** every 10 seconds reads the runs through
    the shared 20 second cache and force cancels each replaced run.
    `force-cancel` also stops steps with `if: always()`, so the run frees its
    runner at once. Each cancel goes to `dashboard.log`. The open PRs of a
    repo with an unfinished PR run are read once a minute.
  - **`instrumentation.ts`** starts the loop with the server, so it works
    with no tab open.
  - **`CANCEL_SUPERSEDED=off`** in `.env.local` turns it off.
- **Limits** a run dies up to 30 seconds after the newer one shows. A manual
  re-run of an older commit dies too while a newer run of its branch exists.
  The page server must run.
- **Steps**
  1. This spec.
  2. The picker, its tests and the loop.
  3. Docs and changelog.
- **Docs** `README.md`, `docs/features.md`, `docs/architecture.md`,
  `CHANGELOG.md`.

### 2026-10-29 Long lists scroll inside their card

- **Why** the waiting column, and any list on the page, can grow to dozens of
  rows and push the rest of the page down.
- **Changes**
  - **`app/styles.css`** the job lists of the Now card and the Runners list
    stop at 420 px and scroll. The runs table stops at 70% of the window
    height and scrolls, with its head row pinned on top.
  - **`cards/latest-runs-table.tsx`** the table sits in a scroll box.
- **Steps**
  1. This spec.
  2. The styles and the table box.
  3. Docs and changelog.
- **Docs** `docs/features.md`, `CHANGELOG.md`.

### 2025-10-29 A progress bar and a time left on each running job

- **Why** the person wants to see how far a running job got and when it ends,
  without opening its log.
- **Changes**
  - **`status/org-status.ts`** each job keeps its step count, its current
    step and its end time. For a workflow with a running job, the page also
    asks `GET /repos/{repo}/actions/workflows/{id}/runs?status=success` for
    its 3 latest successful runs and reads their jobs. The latest 5 runs of a
    busy repo are often all queued, so they can't serve here. A finished run
    doesn't change, so its jobs stay in memory for good, up to 200 runs.
  - **`status/progress.ts`** the typical time of a job is the median time of
    the same job name in those successful runs. The bar fills by elapsed
    time over the typical time, capped at 99 %. Without a past run it fills
    by finished steps over all steps.
  - **`status/placement.ts`** each live job carries its steps and its
    typical time.
  - **`cards/job-progress.tsx`** the bar under a running job, with
    `step 4 of 9: Build` and `about 3 min left`, or `2 min over the usual 5`
    once it runs long.
  - **`cards/live-jobs-card.tsx`** the bar on the jobs of this PC and of other
    runners. A queued job gets none.
- **Limits** the estimate needs a successful run of the same workflow with a
  job of the same name. Steps come from GitHub, which updates them every
  few seconds, and the page reads them every 15 to 20 seconds.
- **Steps**
  1. This spec.
  2. Steps, past jobs and the estimate, with tests.
  3. The bar.
  4. Docs and changelog.
- **Docs** `docs/features.md`, `docs/architecture.md`, `CHANGELOG.md`.

### 2026-10-29 Purge all runs of the table

- **Why** the person wants to clear many runs at once, such as every failed
  run or every run of one repo, without pressing Purge on each.
- **Changes**
  - **`status/purge.ts`** `purgeRuns` purges a list of runs, 5 at a time,
    and returns the runs it failed on with their errors.
  - **`status/run-actions.ts`** a server action that checks each repo and
    run id, then purges them all.
  - **`cards/latest-runs-table.tsx`** a Purge all button in the toolbar. It
    acts on every run the filter and the search match, past the 60 rows the
    table shows too. It asks to confirm with the count first, then shows how
    many it purged and the first error.
- **Limits** a run that won't stop within 60 seconds stays, like with Purge.
- **Steps**
  1. This spec.
  2. `purgeRuns` with tests, and the server action.
  3. The button.
  4. Docs and changelog.
- **Docs** `docs/features.md`, `docs/user-flows.md`, `docs/architecture.md`,
  `README.md`, `CHANGELOG.md`.

### 2026-10-30 Purge all clears every run

- **Why** the person pressed Purge all to clear the runners and saw 5 runs
  go while the rest stayed. The page holds the latest 5 runs of a repo, so
  older runs moved up. The rows also gave no sign they were being purged.
- **Changes**
  - **`cards/purge-all-button.tsx`** purges in rounds. After each round it
    reloads the page and purges the matched runs it hasn't tried, until none
    are left. A run it tried once stays out, so a run GitHub refuses can't
    loop. A load that still lists a deleted run is read again, up to 6 times.
  - **`cards/latest-runs-table.tsx`** grays each row the purge takes, and
    swaps its buttons for "Purging". A single Purge grays its row the moment
    it starts, and an error brings the row back.
  - **`status/run-actions.ts`** the result names the runs that failed.
- **Limits** a run that starts while the purge runs and matches goes too.
- **Docs** `docs/features.md`, `docs/user-flows.md`, `docs/architecture.md`,
  `README.md`, `CHANGELOG.md`.

### 2026-10-29 Place labels that say what they mean

- **Why** the person read "On this PC" in Latest runs and asked what it means,
  since every run of theirs builds on this PC. The label shows only while a
  run builds, and the page didn't say so.
- **Changes**
  - **`cards/icons.tsx`** each place gets a label with a verb and a hint:
    Building on this PC, Queued on GitHub, Building on another runner. The
    hint names who builds the job, for example a GitHub hosted runner.
  - **`cards/latest-runs-table.tsx`** the filter chips use the same labels,
    and each chip and place label shows its hint on hover. A line under the
    heading says the place shows only while a run is unfinished.
- **Steps**
  1. This spec.
  2. The labels, the hints and the line.
  3. Docs and changelog.
- **Docs** `docs/features.md`, `CHANGELOG.md`.

### 2026-10-29 A Running now banner, and every unfinished run on the page

- **Why** the Now card showed a long waiting list and no running job, while
  all 4 runners of this PC were busy. The page read only the latest 5 runs of
  each repo. A busy repo queues 5 newer runs on top of the one that builds,
  so that run dropped off the page. The cancel loop read the same 5 runs, so
  older replaced runs stayed in the queue and took runners.
- **Changes**
  - **`status/org-status.ts`** each repo call asks for 30 runs, at the same
    cost of 1 call. The page keeps every unfinished run of those 30, and the
    latest 5 of the rest. Failed runs get their jobs read only among those 5.
    The jobs of a run in `queued` state stay in memory while the run's
    `updated_at` stays the same, for up to 60 seconds, since 20 queued runs
    cost 20 calls each load.
  - **ETags** each GET sends `If-None-Match` with the ETag of its last
    answer. A 304 costs no rate limit. The page ran out of its 5000 calls an
    hour on 2026-10-29 and showed no runs until the reset.
  - **`status/headline.ts`** a runner of this PC sits idle while a job waits
    for `self-hosted`: the headline turns red and says so.
  - **`cards/running-now-card.tsx`** a wide card right above Latest runs.
    Each running job gets a large row: runner, repo, workflow, job, progress
    bar, start time and Stop. With no job running and a queue, the card says
    how many jobs wait and that no runner takes them.
  - **`cards/runners-card.tsx`** each runner row names the job it builds,
    with a link to its log.
- **Limits** a repo with over 30 runs since its oldest unfinished one hides
  that run. The idle check uses the labels `self-hosted` and `local`. A job
  that asks for macOS waits for the Mac and doesn't count.
- **Steps**
  1. This spec.
  2. The run window, the jobs cache and the idle check, with tests.
  3. The Running now card and the jobs in the Runners card.
  4. Docs and changelog.
- **Docs** `docs/features.md`, `docs/architecture.md`, `CHANGELOG.md`.

### 2026-10-29 The usual time counts cancelled and failed runs, over a window of 10

- **Why** the usual time came from the 3 latest successful runs only. A job
  cancelled after 10 minutes says the job takes 10 minutes or more, and the
  page dropped that. Three runs also react slowly when a job gets faster or
  slower.
- **Changes**
  - **`status/org-status.ts`** reads the 10 latest finished runs of the
    workflow, any conclusion, in 1 call. Their jobs stay in memory as before,
    since a finished run doesn't change.
  - **`status/progress.ts`** a successful job gives its full time. A
    cancelled, failed or timed out job gives a lower bound: it ran this long
    and still had work left. A skipped job counts for nothing. The usual time
    is the Kaplan-Meier median of these times. A lower bound under the
    median only shrinks the pool of jobs, and a lower bound above it pushes
    the median up. With no full time over the middle, the usual time is the
    longest time seen, so 3 jobs cancelled at 10 minutes give 10 minutes.
  - **Window** each new finished run pushes the oldest of the 10 out. More
    fast runs pull the usual time down, more slow ones push it up.
- **Limits** a run cancelled by a newer push counts as a short lower bound,
  which moves the median little. A window of 10 cancelled runs and no
  success gives the longest of them, which can sit under the real time.
- **Steps**
  1. This spec.
  2. The window and the median, with tests.
  3. Docs and changelog.
- **Docs** `docs/features.md`, `docs/architecture.md`, `CHANGELOG.md`.

### 2026-10-29 How long a run took, and the time of each step

- **Why** the person asked to see in Latest runs how long each build took,
  and where that time went step by step.
- **Changes**
  - **`status/org-status.ts`** each run keeps `run_started_at` from the runs
    call, at no extra cost.
  - **`status/durations.ts`** the length of a run: from its start to its
    last update once it has finished, and up to now while it builds. A run
    still in the queue says "in queue". GitHub starts a run when it is
    created, so the wait for a runner counts in. The breakdown row shows
    the time of each job without that wait.
  - **`cards/latest-runs-table.tsx`** a Took column, sortable. A click on
    the time opens a row under the run with each job and its steps, each
    with its time and a bar in scale with the longest step of the run.
  - **`status/run-actions.ts`** a server action reads the jobs of 1 run with
    the step times. The page asks only when a row opens, so the rate limit
    stays as it was. An open row of an unfinished run reads again on each
    refresh. GitHub answers 304 to an unchanged run, which costs no calls.
- **Limits** a rerun counts from the start of its latest attempt. GitHub
  keeps step times to the second, so a short step shows 0 s.
- **Steps**
  1. This spec.
  2. The run length and the step times, with tests.
  3. The column and the breakdown row.
  4. Docs and changelog.
- **Docs** `docs/features.md`, `docs/architecture.md`, `CHANGELOG.md`.

### 2026-10-29 START.cmd runs the latest version

- **Why** after each merge the person had to run `dashboard\install.ps1` as
  admin to see the new page. They asked for one script that pulls, installs
  and starts the latest version.
- **Changes**
  - **`windows/start.ps1`** pulls the default branch first with
    `git pull --ff-only`, when the checkout sits on it. A pull that fails,
    such as with local edits in the way, says so and goes on with the code
    on disk.
  - **Rebuild** `dashboard\install.ps1` writes the commit of `dashboard/` it
    built to `dashboard/.built-commit`. `start.ps1` compares that commit
    with the latest one that touched `dashboard/`. A mismatch, or no file,
    runs `install.ps1`, which asks for admin, rebuilds and restarts the
    page. Otherwise the page task starts as before.
- **Limits** a checkout on another branch skips the pull. Runner scripts
  don't rerun, since a runner update needs its own install.
- **Steps**
  1. This spec.
  2. The pull and the rebuild check.
  3. Docs and changelog.
- **Docs** `README.md`, `docs/features.md`, `docs/user-flows.md`,
  `docs/architecture.md`, `CHANGELOG.md`.

### 2026-10-29 Runners card spans the page

- **Why** the Runners card was the one card without `wide`, so it sat in a
  300px cell beside two empty ones and scrolled its list in a narrow box.
- **Changes**
  - **Width** the card spans the full row, like the other cards.
  - **Columns** the runners sit in a grid of columns at least 240px wide, so
    four runners fit in one or two rows on a desktop and one column on a
    phone.
- **Steps**
  1. This spec.
  2. The layout.
  3. Docs and changelog.
- **Docs** `docs/features.md`, `CHANGELOG.md`.

### 2026-10-29 Audit fixes: safer sweep, a host check, faster renders

- **Why** an audit of the whole repo found that the sweep could cancel the
  first run of a new PR, that any site could reach the server actions
  through DNS rebinding, and that each render waited on PowerShell and on
  GitHub with no timeout.
- **Changes**
  - **Sweep** a PR run counts as closed only when the open PR list was read
    after the run started. A repo whose PR list fails is left out, and the
    rest of the sweep goes on. The newer-run rule covers `push` and
    `pull_request` runs only. The sweep runs in the production server only.
    Each log line starts with the time and gives the reason.
  - **`proxy.ts`** answers 421 to a request whose Host isn't localhost,
    `127.0.0.1` or `[::1]`. `next.config.ts` forbids framing.
  - **State** the caches of `org-status.ts` sit on `globalThis`, so the page
    and the sweep share them. An expired status is served at once while a
    new load runs.
  - **Timeouts** GitHub calls give up after 20 s, PowerShell after 15 s. A
    failed PowerShell probe keeps the last snapshot for a minute. GitHub errors carry
    their status, and a refused token or a rate limit says so.
  - **Page** the idle alert counts the jobs the idle runner could take. A
    release goes to the one run of its repo that ended nearest to it. Light
    mode text and the dark active chip reach 4.5:1. Buttons, search and
    progress bars get names. A page whose refreshes hang for 45 s says so, and a
    hidden tab skips its refresh.
  - **`install.ps1`** keeps the other lines of `.env.local`, and turns off
    Next telemetry.
  - **CI** `.github/workflows/checks.yml` runs the checks on the Windows
    runner, and Dependabot proposes updates.
- **Steps** one commit per fix, then docs and changelog.
- **Docs** `README.md`, `docs/features.md`, `docs/architecture.md`,
  `CHANGELOG.md`.

### 2026-10-29 One Running now card in place of Now and Running now

- **Why** the person saw that the Building on this PC column of Now and the
  Running now card list the same jobs, each with its bar and Stop. They asked
  to merge the two.
- **Changes**
  - **`cards/live-jobs-card.tsx`** the card is called Running now, with the
    count of jobs that build. It keeps its 3 columns: Building on this PC,
    Queued on GitHub, Building on another runner. It gets the blue frame, the
    idle alert and the red frame from the old Running now card.
  - **`cards/running-now-card.tsx`** goes, with its styles.
  - **`app/page.tsx`** the merged card stays at the top of the page.
- **Steps**
  1. This spec.
  2. The merged card.
  3. Docs and changelog.
- **Docs** `docs/features.md`, `docs/user-flows.md`, `CHANGELOG.md`.

### 2026-10-30 PR column in Latest runs

- **Why** the person asked for a column with the PR number.
- **Changes**
  - **`cards/latest-runs-table.tsx`** a PR column after Branch lists each PR
    of the run as a `#number` link, and sorts by the first PR number. The PR
    links leave the Branch cell. Search matches the PR number.
- **Steps**
  1. This spec.
  2. The column.
  3. Docs and changelog.
- **Docs** `docs/features.md`, `CHANGELOG.md`.

### 2026-10-30 Stop shows Stopping, then Stopped, and frees the runner at once

- **Why** the person pressed Stop and the button went back to Stop while
  GitHub was still cancelling. They asked for Stopping at once, then
  Stopped, with the button disabled the whole time. A cancelled run kept its
  runner busy through its `if: always()` steps, so the next release waited.
- **Changes**
  - **`status/run-actions.ts`** Stop calls `force-cancel`, so the runner
    takes the next job as soon as the run ends. A new `runFinished` action
    reads whether a run is completed.
  - **`cards/run-controls.tsx`** Stop goes to Stopping on the click and stays
    disabled. The button asks `runFinished` every 2 seconds and then shows
    Stopped. An error puts Stop back with the message.
  - **`cards/live-jobs-card.tsx`** the buttons get the run id as their key,
    so a new job on the same runner starts with a fresh Stop.
- **Steps**
  1. This spec.
  2. Force cancel and the Stopping, Stopped states.
  3. Docs and changelog.
- **Docs** `README.md`, `docs/features.md`, `docs/user-flows.md`,
  `docs/architecture.md`, `CHANGELOG.md`.
- **Limits** Stop skips `if: always()` steps now, like Purge.

### 2026-10-31 The page shows inside the Workbench launcher

- **Why** the person wants the CI page in a tab of the Workbench launcher, the
  window that holds every tool of the workspace.
- **Changes**
  - **`dashboard/next.config.ts`** `frame-ancestors` lets the launcher on
    `http://127.0.0.1:47821` frame the page. Other sites still can't. The
    `X-Frame-Options: DENY` header goes, since it can't name an allowed site
    and would block the launcher in older browsers.
  - **Dev** `pnpm dev` also lets any `127.0.0.1` port frame the page, so a
    launcher started with `--dev` on a free port can show it.
- **Steps**
  1. This spec.
  2. The headers.
  3. Docs and changelog.
- **Docs** `README.md`, `docs/features.md`, `CHANGELOG.md`.

### 2026-10-31 A Releases tab: the latest release of each app, its changes, and install of several at once

- **Why** the person wanted to put releases of many apps on the phone over
  adb in one go, ticking them in a list. They also need to see which release
  is the latest, which app still builds a newer one, and what changed.
- **Changes**
  - **`app/page.tsx`** two tabs under the heading: Status, as before, and
    Releases at `/?tab=releases`. The Releases tab names how many apps build.
  - **`status/latest-releases.ts`** groups the public releases by app, keeps
    the newest of each, and finds the repo behind it. A run on `main` that
    hasn't finished marks the app as building. A failed run on `main` after
    the release marks the last build as failed. Only push, dispatch and
    `workflow_run` runs count, since Dependabot runs on `main` release no app.
  - **`status/releases.ts`** a release keeps its notes as the HTML GitHub
    renders, with each link opening a new tab. `lumiere-player` owns the
    `lumiere` releases.
  - **`status/org-status.ts`** the releases call asks for `body_html`.
  - **`cards/releases-card.tsx`** a row per app: a tick box when the release
    has an APK, the release link, its age, the build state, and the notes
    behind a Changes toggle. Install selected puts the ticked APKs on the
    phone one by one through `installRelease`, and each row shows its result.
- **Steps**
  1. This spec.
  2. Release notes and the per app grouping, with tests.
  3. The tab and the card.
  4. Docs and changelog.
- **Docs** `README.md`, `docs/features.md`, `docs/user-flows.md`,
  `docs/architecture.md`, `CHANGELOG.md`.
- **Limits** a release with several APKs installs the first one. The public
  repo keeps 3 releases per app, so the tab shows only the newest.

### 2026-10-31 A new icon from the icons skill

- **Why** every internal tool with a UI gets an icon drawn through the
  `icon-styles` skill, picked from 10 styles.
- **Pick** `02-circuit`: a gold check mark traced on a green board, with
  round pads. Its small variant, the check alone, serves 32 px and below.
- **Files** `dashboard/icon.ico` for the Startup shortcut,
  `dashboard/app/icon.svg` for the tab, all 10 drafts in
  `design/icons/2026-10-31`.
- **Docs** `docs/features.md`, `CHANGELOG.md`.

### 2026-11-01 A bolder icon

- **Why** the person asked for a cooler icon than the gold circuit check.
  A second round of `icon-styles` drew 10 styles the first round lacked.
- **Pick** `05-gradient-mesh`: a white loop arrow round a check on a teal to
  violet gradient tile.
- **Files** `dashboard/icon.ico` for the Startup shortcut,
  `dashboard/app/icon.svg` for the tab, all 10 drafts in
  `design/icons/2026-11-01`.
- **Docs** `docs/features.md`, `CHANGELOG.md`.

### 2026-11-05 The Releases tab opens first, with each app's pipeline state, its wait and the cancel reason

- **Why** the person opened the page to see whether a release was on its way
  and had to read the runs table to tell. The Releases tab showed the newest
  release of each app but not what the next one did, how long it still took,
  nor why a release stopped.
- **Changes**
  - **`app/page.tsx`** the Releases tab opens by default at `/`. Status
    moves to `/?tab=status`. The Releases tab names how many apps build and
    how many errored.
  - **`status/cancel-log.ts`** each force cancel appends its reason to
    `dashboard/cancel-reasons.jsonl`: repo, run id, the words and the time.
    Stop and Purge write theirs too, so a release stopped by hand says so.
  - **`status/cancel-superseded.ts`**, **`status/run-actions.ts`** record the
    reason of each cancel they make.
  - **`status/latest-releases.ts`** per app the state of its release
    pipeline: released, building, queued, errored, cancelled with the reason,
    gate-held, or no release yet. A building or queued run carries the time
    since it was created, its queue wait included, and, when the finished
    runs of its workflow give the usual time, the time left until the
    release.
  - **`cards/releases-card.tsx`** a row per app: the state as a colored
    chip, the wait under it, the cancel reason on a cancelled row, the
    release link with its age, and the notes under Changes. The tick and
    Install flow stays.
  - **`demo/fake-github.ts`** made up runs for every state, so
    `mise run demo` shoots them all.
- **Steps**
  1. This spec.
  2. The cancel log and the release state machine, with tests.
  3. The card, the default tab and the demo data.
  4. Docs and changelog.
- **Docs** `README.md`, `docs/features.md`, `docs/user-flows.md`,
  `docs/architecture.md`, `CHANGELOG.md`.
- **Limits** the reason of a cancel older than the file's last 200 lines is
  gone. A run the page cancels by hand names the button, the sweep names its
  cause. An app with no release yet shows once a workflow of its repo runs
  after another, which is how every release workflow here starts. A restart
  of the page keeps the reasons, they sit in the file.

### 2026-11-12 Every long list scrolls in its own box, under a pinned header

- **Why** the person asked for each long list in a scroll box, with the
  header held on top. The Releases and Sites lists and the cancellation
  history grew the page, so the headline and the tabs scrolled away.
- **Changes**
  - **`app/page.tsx`** the headline and the tabs sit in one page head.
  - **`app/styles.css`** the page head sticks to the top of the window. The
    Releases and Sites lists and the cancellation history stop at 60% of the
    window height and scroll, like the job and runner lists. Each card title
    and toolbar stays above its box, and the runs table keeps its head row
    pinned.
  - **`cards/cancellation-history.tsx`** the list gets the scroll class.
- **Steps**
  1. This spec.
  2. The page head, the CSS and the class.
  3. Changelog.
- **Docs** `CHANGELOG.md`.

### 2026-11-13 The page stays in English

- **Why** the org rule asks for 9 languages in each app, and the page shows
  English only.
- **Decision** the page stays English. It is a local tool on the owner's PC,
  with one reader, no store listing and no users. Its text names runner
  scripts, log lines and GitHub states, which have no translation. A move to
  catalogs costs each card and each future string 9 copies for no reader.

### 2026-11-15 Colors that read at a glance, and a machine filter on every tab

- **Why** red marked plain facts, such as the Oracle chip and a 76% failed
  line, so a real error didn't stand out. A good release looked like any
  other row. Skipped showed green and cancelled yellow with the same icon,
  and the two words meant nothing to a new reader. Each tab also needs a
  quick way to see one machine only.
- **Colors** each color MUST mean one thing, and a key under the tabs MUST
  say it in plain words:
  - **Green** it worked. A released app or a deployed site gets a green
    row, a green bar on its left and a solid green chip.
  - **Red** it broke and needs a look: a failed run, an errored release, a
    stopped runner, an install error. Red MUST NOT mark anything else.
  - **Gray** it ended without a result: `Stopped` for a cancelled run, `Not
    needed` for a skipped one. Each says why on hover.
  - **Blue** it builds now. **Yellow** it waits, or a number looks worse,
    such as a fail share of 25% or more.
- **Machines** each machine keeps its own color, none of them red, green,
  gray or yellow: This PC blue, Oracle teal, Blacksmith purple, GitHub pink.
- **Machine filter** chips under the tabs pick All, This PC, Oracle,
  Blacksmith or GitHub. The pick sits in `?machine=` and in a cookie, so it
  stays on each tab and after a refresh. It keeps the runs, releases, sites,
  live jobs, runners and trends that touch that machine. The headline still
  counts every machine.
- **Changes** `app/styles.css`, `app/releases.css`, `app/trends.css` for
  the tokens and rows, `status/headline.ts` for the gray tone,
  `cards/icons.tsx` for the words and the skip icon, `cards/color-key.tsx`
  and `cards/machine-filter.tsx` new, `status/machine-filter.ts` for the
  pick and the filters, `proxy.ts` for the cookie, `app/page.tsx` to apply it.
- **Docs** `docs/features.md`, `README.md` where they name the colors.

### 2026-11-15 A tab click shows the tab's skeleton at once

- **Why** a click on Releases, Status or Trends left the old page up for
  about 5 seconds while the server read GitHub and the history, so the page
  looked frozen.
- **Changes**
  - **`cards/tab-switch.tsx`** new. The tab links and the tab body as client
    parts. A plain click marks the new tab at once through `useOptimistic`
    and the `onNavigate` of `Link`, and the body shows gray placeholder
    cards in the new tab's shape until the server's page comes. A Ctrl or
    middle click still opens the tab in a new browser tab.
  - **`app/page.tsx`** renders the tabs and the body through it.
  - **`app/releases.css`** the placeholder cards and their pulse, which
    stops under reduced motion.
- **Steps** the spec, then the component, the page and the styles.
- **Docs** `docs/features.md` and `CHANGELOG.md`.

### 2026-11-17 The cancellation history has a cap

- **Why** 550 runs made 961 KB of HTML on each 15 s refresh, and
  `cancel-reasons.jsonl` reached 2.5 MB and 13,901 lines with no cap.
- **Change** the card shows the newest 100 rows and says how many it hides.
  Past 1 MB, an append trims the log to its newest 1000 lines. A failed trim
  doesn't block the cancel, since the entry is on disk first.
- **Release on CI** the owner kept the button for apps with no release yet,
  as the 2026-11-11 entry asked.

### 2026-11-26 The page keeps to a share of the GitHub limit

- **Why** the page server alone took about 4600 of the 5000 calls an hour of
  the gh token on 2026-11-26, with no tab open. Agents on the same token then
  hit `API rate limit exceeded`. A status load with ETags costs 0 calls when
  nothing changed, but the run history, the workflow files and the Blacksmith
  count read with no ETag, and the history window moved each pass, so no
  answer came back as 304.
- **Changes**
  - **ETags in `callGitHub`** every GET sends the ETag of its last answer,
    whoever calls it. Up to 1500 answers stay in memory, the most recently
    used kept.
  - **History window** the run history reads from the start of an hour, so
    its URLs stay the same for an hour and quiet repos answer 304.
  - **Idle pace** a status load lasts 20 s while a tab looked at the page in
    the last 2 minutes. With no tab, the sweep and the router reload every
    60 s.
  - **Low quota** below 30% of the limit until its reset, status loads last 2
    minutes and the run history and billing counts wait for the reset.
  - **Counter** `status/github-budget.ts` counts the paid calls by kind of
    path and writes a line to `dashboard.log` every 10 minutes, with the
    quota left.
- **Steps** the spec, then the budget module and its test, `callGitHub`, the
  pace in `fetchOrgStatus`, the history window and the guards.
- **Docs** `docs/features.md` and `CHANGELOG.md`.

### 2026-11-26 Apps and sites move to Archon

- **Why** the Releases tab built its app list from CI runs, so an app with no
  recent run, such as Guitar Upscale, went missing. Its Release on CI, Build
  locally, Install and Deploy site buttons also repeated the Apps and Sites
  tabs of Archon, the launcher in `workspace` (workbench-soft/workspace#324).
  The page keeps the CI view: runners, runs, cloud usage, trends.
- **Changes**
  - **Tabs** the page shows Status and Trends, and Status opens first.
    `/?tab=releases` falls back to Status.
  - **Pointer** one line under the tabs reads "Apps and sites live in Archon:
    Apps and Sites tabs.", with no buttons.
  - **Removed cards** `releases-card.tsx`, `release-*.tsx`, `sites-card.tsx`,
    `install-button.tsx`, `local-main-button.tsx`, `dev-key-notice.tsx`,
    `webos-install.tsx`, with their CSS.
  - **Removed modules** the server actions and `status/*` modules only those
    cards read, with their tests, once `knip` and `tsc` show no other import.
    The Release column of the runs table keeps `releases.ts` and its link,
    without the Install button.
  - **Storage cleanup** Clean old APK releases & artifacts sat on the
    Releases tab. It frees CI storage, so it moves to the Status tab.
  - **Demo** the screenshots of the Releases tab go from `demo/` and the
    README.
- **Steps** the spec, then the page and the tab switch, then the dead cards
  and modules, then the docs.
- **Docs** `README.md`, `docs/features.md`, `docs/architecture.md`,
  `docs/user-flows.md`, `specs/releases.md`, `specs/site-deploy.md`,
  `CHANGELOG.md`.

### 2026-11-30 The page answers "is CI fine" first, in the house look

- **Why** the person asked for a rework of each internal tool: the most
  direct way to work with it, with a look at the level of the best design
  studios. Archon settled the house look the same day, in the 2026-11-30
  entry of `specs/archon-design.md` of `workspace`. This page now takes it,
  so the tools read as one family.
- **Each feature stays** each card, button and link of the old page is still
  there. What changes is the order, the words and the look.

#### What the walk through the old page found

`dashboard/demo/walk.ts` drew the Status and Trends tabs in light and dark, at
1440 px and at 390 px, with the made up runs of `demo/fake-github.ts`.

- **First answer** the headline listed counts, such as "Building 1 job on this
  PC, 1 on other runners, 2 waiting on GitHub". It didn't say whether CI was
  fine, and a blue dot read like a link.
- **What needs a hand** a failed run sat in row 5 of Latest runs, under 3
  cards. The page had no list of what to fix.
- **Noise on top** 3 lines sat between the tabs and the first card: the
  Archon pointer, the machine chips and a five colour key.
- **Code names** the Cloud runners card opened with `CI_RUNNER`,
  `CI_HEAVY_RUNNER` and `CI_WINDOWS_RUNNER`. Runner rows showed the labels
  `self-hosted`, `heavy` and `local`, and "this PC: idle GitHub: idle".
  Queued jobs read "waits for This PC: self-hosted, heavy".
- **Same weight** each run row held up to 4 buttons of one look, and Purge,
  which deletes logs, looked like Stop.
- **Runs** a failed run linked its job, not the log line of the failed step.
- **Bare numbers** "This PC 14 days: 165 runs · 12% failed" gave no trend.
- **Phone** the runs table cut off at the right edge at 390 px, so the result,
  the time and the buttons of a run were out of view.
- **Empty** an empty column was one grey line.
- **Look** radius 10 px on cards and 999 px on chips, the type in 6 sizes
  from 11 to 26 px, spacing in 2, 4, 6, 8, 10, 12, 16, 20 and 24 px, and a
  pulse on the busy dot that ran without end.

#### What the page answers, in order

1. **Is CI fine** a verdict band at the top: an icon in its tone, the verdict
   and a line under it.
   - **Fine** "CI is fine" in green, when no runner is down, no run waits on
     an idle runner and the newest run of each workflow passed.
   - **Building** "CI is building" in the accent, when jobs run and no
     problem is open.
   - **Needs a hand** "CI needs a hand" in amber, when a newest run failed or
     a job waits over 10 minutes.
   - **Down** "CI is down" in red, when a runner of this PC is stopped, no
     runner is online, a runner sits idle while a job waits, or GitHub is out
     of reach.
   - **The line** the old headline text, such as "Building 1 job on this PC",
     stays under the verdict.
2. **Four numbers** beside the verdict, each with its meaning: Building now,
   Waiting, Failed in the last 24 h, and Failed share over 7 days with a
   14 day line and the change against the 7 days before.
3. **Needs a hand** a card right under the band, one row per problem, with
   recovery guidance and applicable actions:
   - **A stopped runner** Copy the start command, which starts the boot task
     of that runner as admin, only when it is Ready with no detected listener
     or worker. A Running, Queued, Disabled or missing task gets diagnostic
     guidance without a start action.
   - **An idle runner while a matching job waits** compare Runners → Details
     with Running now, then inspect runner logs if the wait persists. No
     start command is offered: it cannot restart an already-running task.
   - **A failed newest run** the repo, the workflow, "failed at <step>", Open
     the log line, and Retry failed jobs.
   - **A job waiting over 10 minutes** its repo, the machine it waits for and
     Open the run.
   - **GitHub out of reach** the error in plain words.
   - **Empty** "Nothing needs a hand" with what will show up there.
4. **Running now** one list: on this PC, in the cloud, then waiting. A row
   shows the repo, the workflow and job, where it builds, the step, a bar and
   the time left, with Stop and Purge. Idle runners of this PC follow as one
   line of chips.
5. **Latest runs** the table, its filter chips and search. The first column is
   Result. A failed run says "failed at <step>" and links to the log line. At
   phone width each row turns into a card.
6. **Runners** and **Cloud runners** side by side on a wide window. Runner
   rows say Idle, Building or Stopped in words, with the labels folded under
   Details. Cloud runners shows each lane in words and the free minutes as
   bars, and the variable names move under How it routes.
7. **Housekeeping** the storage cleanup, the cancellation history, the colour
   key and the Archon pointer, at the foot of the page.

The top bar holds the name, the Status and Trends tabs, the machine pick and
the refresh time, and stays at the top while the page scrolls.

#### The tokens

`app/tokens.css` holds the house set of `archon/web/style.css` as it is:
`--bg`, `--panel`, `--sunken`, `--hover`, `--text`, `--muted`, `--line`,
`--line-strong`, `--accent`, `--accent-soft`, `--accent-ink`,
`--accent-text`, `--ok`, `--ok-soft`, `--warn`, `--warn-soft`, `--danger`,
`--danger-soft`, `--shadow`, `--shadow-pop`, `--s1` to `--s12`, `--r-chip`,
`--r-ctl`, `--r-card`, `--fast`, `--slow`, `--ease`. Type, focus and motion
follow that entry too.

| Old token   | Now            | Light     | Dark      | Why                                     |
| ----------- | -------------- | --------- | --------- | --------------------------------------- |
| `--card`    | `--panel`      | `#ffffff` | `#181b22` | the house name                          |
| `--bad`     | `--danger`     | `#c0312f` | `#ff8a80` | the house red                           |
| `--busy`    | `--accent`     | `#4f5bd5` | `#8d95ff` | builds now is the one accent            |
| `--chip-on` | `--accent`     | `#4f5bd5` | `#8d95ff` | `--accent-text` keeps 4.5:1 on it       |
| `--warn`    | `--warn`       | `#a8501c` | `#e9a36b` | the house amber, was `#8a6400`          |
| `--ok`      | `--ok`         | `#1a7a49` | `#5fcf8f` | the house green, was `#007a4d`          |
| `--bg`      | `--bg`         | `#f5f6fa` | `#0f1115` | the house page, was `#f6f7f9`           |
| `--muted`   | `--muted`      | `#5a6170` | `#9aa3b2` | the house second line, was `#65697d`    |
| `--m-pc`    | `--m-pc`       | `#4f5bd5` | `#8d95ff` | This PC takes the accent hue            |
| none        | `--muted-soft` | `#eceef4` | `#22262f` | the ground of a stopped or skipped pill |

- **Kept** `--m-oracle`, `--m-blacksmith` and `--m-github`, the machine
  colours of the 2026-11-15 entry, and the chart colours of `app/trends.css`,
  which follow the `dataviz` skill.
- **Max width** 1200 px, was 1100 px, so the two cards of step 6 fit side by
  side.
- **Motion** a hover or a press takes 120 ms and a bar 180 ms. The busy dot
  stops its pulse. The running icon keeps its spin and stops under reduced
  motion.

#### The work

- **Changes**
  - `app/tokens.css` new, the house tokens. `app/styles.css` rewritten on
    them. `app/tabs.css`, `app/trends.css` and `app/machines.css` read them.
  - `app/page.tsx` the new order, the top bar, the band and the foot.
  - `status/verdict.ts` new, with its test: the verdict, the problems with
    their fixes, and the four numbers.
  - `status/org-status.ts` keeps the number of the failed step, so a link
    opens its log line as `#step:<n>:1`.
  - `cards/verdict-band.tsx`, `cards/needs-a-hand.tsx`,
    `cards/copy-button.tsx` and `cards/sparkline.tsx` new.
  - `cards/live-jobs-card.tsx`, `cards/runners-card.tsx`,
    `cards/cloud-card.tsx`, `cards/latest-runs-table.tsx`,
    `cards/run-controls.tsx`, `cards/job-progress.tsx`,
    `cards/storage-cleanup-button.tsx`, `cards/cancellation-history.tsx` and
    `cards/machine-filter.tsx` take the new words and classes.
  - `demo/fake-github.ts` gets `DEMO_STATE`: `busy`, `idle`, `failed`,
    `down` and `empty`. `demo/walk.ts` takes the pictures of each.
- **Language** the page stays in English, per the 2026-11-13 entry.
- **Phone polish** after the merge, the phone pictures showed the run
  buttons at full width and the build time of each machine over three lines.
  The buttons sit in a row and the times stay on one line. The line under a
  verdict other than fine reads "No job builds now" in place of "CI is up
  and idle".
- **Steps** this spec, then the tokens and the styles, then the verdict and
  its test, then the cards, then the demo states and the pictures, then the
  docs.
- **Docs** `README.md`, `docs/features.md`, `docs/user-flows.md`,
  `docs/screenshots/`, `CHANGELOG.md`.

### 2026-12-05 Confirmed scope and recoverable status

- Purge loaded runs snapshots and deduplicates the currently loaded matching
  run IDs before confirmation. The confirmation states count, repositories,
  irreversible log/artifact removal, and exclusion of older and later runs.
- Dispatch at most five runs per batch. Stop remaining prevents subsequent
  batches; an in-flight batch can finish. A transport timeout is an unconfirmed
  outcome, never an assumed deletion or an automatic destructive retry.
- Cancellation status checks are sequential and bounded to one minute. A
  failed or expired check shows Check stop status without resending a cancel.
- Timing reads catch transport failures, expire after 15 seconds, preserve last
  known data as stale, and offer Retry timings without collapsing the row.
- Unit tests cover immutable plans, cancellation, partial/unknown outcomes,
  sequential polling, deadlines and cancelled observation. Browser coverage
  checks the new recovery and confirmation controls in both themes.

### 2026-12-06 Faster cached GitHub JSON reads

- **Why** the status refresh rebuilds an HTTP response from cached text and
  decodes that text again for each unchanged JSON answer.
- **Changes** parse the cached text directly in `status/github-api.ts`.
  Each read returns an independent parsed value. Keep the ETag keys, cache
  limits, quota accounting, timeout, error handling and raw response contract.
- **Acceptance** test fresh and unchanged JSON, replacement ETags, Accept
  variants, caller mutations, raw responses and HTTP errors. Compare repeated
  reads with the same mocked GitHub responses before and after the change.
- **Docs** update `docs/features.md` and `CHANGELOG.md`.

### 2026-12-06 Failure-rate calculation without timing sorts

- **Why** the headline failure rate needs only success and failure counts,
  but currently allocates filtered runs and sorts build durations twice.
- **Changes** count eligible outcomes in one pass without reading build
  times; keep the inclusive date boundary and exclude cancelled or skipped
  runs from the denominator. Preserve the null result when no run qualifies.
- **Acceptance** compare mixed outcomes, date boundaries and empty histories;
  prove the headline calculation does not read timing fields. Compare the
  same synthetic history before and after the change.
- **Docs** update the feature guide and changelog. No UI strings change.

### 2026-12-06 Formatter repair evidence on Windows

The dashboard Checks job runs its formatter diagnostic step explicitly in
Bash so the EXIT trap restores the checkout after emitting the diff. A
formatting failure still fails Checks and blocks release publication.
The workflow contract test covers both the shell and the failure gate.

### 2026-12-08 Fewer GitHub calls after a restart and with no tab open

- **Why** the GitHub login ran out of its 5000 calls an hour on 2026-12-08,
  during a PC restore that restarted the status page 3 times in 10 minutes.
  Each start read the jobs of every finished run again, about 400 calls,
  though a finished run's jobs don't change. With no tab open, the
  cancellation sweep still reloaded every 20 s, and each reload pays for the
  jobs of every running build, since their steps change.
- **Changes**
  - **Jobs kept on disk** `status/finished-jobs-file.ts` saves the jobs of
    finished runs to `finished-jobs.json` every 5 minutes and loads them at
    start, so a restart reads only what changed. `FINISHED_JOBS_FILE` in
    `.env.local` picks another file.
  - **Idle sweep at 60 s** the sweep takes the same pace as the page: 20 s
    while a tab watches, 60 s with none, 2 minutes on a low quota. It still
    skips a stale status. GitHub's own concurrency stops an older run of the
    same workflow at once, so the sweep only catches the rest, now within a
    minute when no tab is open.
  - **Jobs cache fits a load** after the first two changes merged, the
    budget line showed 4058 calls paid in 10 minutes, 3832 of them jobs
    reads. The memory cache of finished runs' jobs held 400 runs in the
    order they were first read, fewer than one load needs, so each reload
    dropped runs the next load read again. It now holds 2000, and a run a
    load asks for moves to the end, so the cap drops the runs unused longest.
  - **Trends wait** the run history reads 40 jobs each 10 minutes, down
    from 120, and none while less than half the hour's quota is left. A new
    PC filled its Trends tab with up to 720 jobs reads an hour.
  - **Honest counter** the budget line no longer counts a 403 or 429 that
    GitHub sends once the quota is spent, since it costs nothing. The line
    then shows what the page spent, not what it tried.
  - **Queued runs read once** after the 21:23 reset the page still paid
    4226 calls in 10 minutes, 3990 of them jobs reads, yet only 332 finished
    runs. The jobs of a queued run lasted 1 minute, and an empty list, a run
    with no jobs yet, counted as a failed call and read again on each load.
    A queued run's jobs now last 10 minutes while its `updated_at` stays,
    an empty list included. Only a failed call reads again.
  - **Half stays for the agents** the page slows to 2 minute loads, and
    stops the history, billing and self-heal reads, below half the hour's
    quota instead of 30%. This replaces the 30% of the 2026-11-26 entry.
- **Acceptance** a test loads saved jobs and reads no jobs call for them, a
  broken file starts empty, and the urgent sweep reloads after 60 s idle,
  not 25 s. Past the cap, the run unused longest goes and a run in use
  stays. A refused call at 0 left adds nothing to the budget line.
- **Docs** `specs/build-cancellation.md`, `docs/features.md` and
  `CHANGELOG.md`.

### 2026-12-09 A hard cap on the page's share of the GitHub quota

- **Why** after the 09:34 reset on 2026-12-09 the gh login spent about 290
  calls in 30 s and then about 175 a minute, and the page server held up to
  52 connections to the API in each burst. At that pace the 5000 ran out in
  under 30 minutes. Each fix before this one cut one kind of read, and the
  low quota rule only slowed status loads to 2 minutes. Each load still paid
  for the jobs of every running build: 1167 calls in 10 minutes with 280
  left on 2026-12-08.
- **Changes**
  - **One gate** `requestGitHub` checks `pageOverBudget()` before each read.
    Past the gate, a read with a kept answer returns it without a call, and
    one without throws a 429 error that the callers already handle. Writes,
    such as a cancel or a rerun, still go.
  - **Paced share** the page may pay 300 calls at the start of a quota hour,
    then up to half the hour's limit spread over the hour, 2800 in all. It
    stops at once below half the quota left, whoever spent it.
  - **Hour count** `noteAnswer` counts the calls paid in the quota hour that
    GitHub's reset time names, and starts again at the next reset.
- **Acceptance** the test pays 300 calls at the start of the hour and the
  gate closes, opens again a quarter in, closes after 625 more, and opens at
  the reset. Below half the quota the gate stays closed, whatever the page
  paid.
- **Docs** `docs/features.md` and `CHANGELOG.md`.

### 2026-12-09 Fewer reads under the cap

- **Why** from 09:37 to 09:47 on 2026-12-09 the page paid 2770 of the 3130
  calls the gh login spent: 2077 jobs reads and 591 runs lists. The cap
  above keeps the page to its share, but a page that spends its share on
  repeats shows stale runs.
- **Changes**
  - **Building runs once a minute** an unfinished run's jobs stay while
    its `updated_at` stays, for up to 10 minutes. A run with a job that
    builds reads them again after a minute, since its steps move without a
    change to the run.
  - **Jobs out of the ETag cache** the jobs of a run have their own caches
    in `run-jobs.ts`. Their answers no longer go into the 1500 ETag
    answers, where they pushed out the runs lists, so an unchanged repo
    answers 304 again. The cap still applies to the jobs reads.
- **Acceptance** a building run reads its jobs once within a minute and
  again after it, and a run whose jobs all wait reads them only when the
  run changes.
- **Docs** `docs/features.md` and `CHANGELOG.md`.

### 2026-12-09 One PC runs the org loops

- **Why** FENRIR and NIFELHEIM each run the page, and each ran the
  cancellation sweep, the cloud router, self-heal and the Play tick. Those
  read and write the whole org, so each read and each fix happened twice on
  the shared gh quota.
- **Changes**
  - **Lease** `status/org-leader.ts` keeps `{ pc, until }` in the org
    variable `LOCALCI_LEADER`. A PC reads it every 2 minutes. It takes a
    missing or lapsed lease, and renews its own one when under 2.5 minutes
    of its 6 are left, so most reads of the other PCs answer 304.
  - **Low quota** a PC takes another PC's lease only while the quota is
    above the low mark, since a held-back read may show an old lease.
  - **Gate** `instrumentation.ts` starts the four org loops once the PC holds
    the lease. Run history, the budget log and the finished jobs file stay on
    every PC, since each page shows them.
  - **Fallback** a 401, a 404 or a 403 that isn't a rate limit starts the
    loops on that PC as before.
  - **Card** the self-healing card on another PC says "Runs on" and the
    holder's name instead of "Not confirmed running".
- **Acceptance** a missing lease gets created, another PC's live lease
  stays, a lapsed one gets taken, and this PC's own lease gets written only
  near its end.
- **Docs** `docs/features.md` and `CHANGELOG.md`.

### 2026-12-09 Ten percent of the quota

- **Why** the owner wants the CI pages under 10% of the gh login's 5000
  calls an hour in normal use. The cap above let one page take half, and a
  restart of the page paid 804 calls in 10 minutes, since its ETag answers
  lived in memory.
- **Changes**
  - **Cap** `pageOverBudget` holds a page to its share of the hour, spread
    over it, with an eighth of the share at once. The PC that holds
    `LOCALCI_LEADER` gets 8%, 400 calls; each other PC 2%, 100 calls.
    A PC without a lease, on a 401 or 404, takes 8%.
  - **Cache file** `status/github-cache-file.ts` saves the newest ETag
    answers, up to 40 million characters, and the hour's spend to
    `github-cache.json` every 2 minutes. The built server loads them at
    start, so a restart answers 304 where nothing changed, and the cap
    still counts what the hour already paid.
  - **History** the run history reads the jobs of 10 runs per 10 minutes,
    down from 40.
- **Acceptance** a saved ETag goes out after a restart and its 304 costs
  nothing; the hour's spend comes back until its reset; a follower stops at
  13 calls at the start of the hour and the leader at 50.
- **Docs** `docs/features.md` and `CHANGELOG.md`.

### 2026-12-09 Bound actual GitHub HTTP dispatch

- **Why** The existing hourly paid-call cap does not limit conditional HTTP
  requests, bursts of concurrently issued reads, or requests after explicit
  secondary throttling.
- **Changes** The shared dashboard transport MUST hold no more than four
  active slots per process, check the hourly read cap again at dispatch
  including possible in-flight charges, and reserve a rolling 60-second
  local budget of 80 read points and 100 total points. Each read costs one
  local point and each write five. This is a conservative local estimate,
  not a measurement of GitHub's actual secondary-limit point costs.
  Waiting writes have priority, and the queue times out after 20 seconds.
  Explicit 429, primary exhaustion or secondary-rate-limit 403 responses
  MUST pause further outbound reads and writes until the later applicable
  reset or Retry-After, or at least 60 seconds when neither is available.
  Ordinary permission refusals do not impose a cooldown. Held reads use an
  existing ETag answer where available; uncached operations report 429.
  No automatic retry or credential switching is allowed. The existing
  paced hourly read share and paid-call accounting remain in effect.
- **Acceptance** Simulate 300 simultaneous reads: at most 80 starts in
  the same minute and four active slots; reserve capacity for writes,
  expire the rolling window, and release slots on timeout or rejection.
  Verify conditional 304 requests count towards the transport limit,
  cached reads still work when held, secondary throttling stops new
  network requests, and the hourly check includes pending slots.
- **Evidence** Log dispatch attempts, held operations, throttles and
  peak slots alongside paid-call accounting. These are per-process
  protections and do not prove aggregate quota usage or installation
  on other machines.

### 2026-12-09 Fresh inventory for cleanup under the quota cap

- **Safety** storage cleanup MUST obtain every required page from a current
  GitHub response or a server-confirmed 304. A locally held-back cached
  response MUST NOT authorize deletion planning. A blocked preview reports
  its error before any cleanup plan is created.
- **Acceptance** verify a valid conditional response, cached display
  fallback and rejection of stale cleanup inventory. Keep the real quota
  limiter active in browser checks. Use an independent, small synthetic
  repository inventory to exercise the explicit confirmation and the
  existing failed-inventory recovery scenario.

### 2026-12-15 Concurrent GitHub cache saves

- Each save writes its own temporary file next to the cache before replacing it.
  Overlapping saves cannot rename or overwrite one another's temporary files.
- A failed replacement removes its own temporary file and preserves the destination.
- Acceptance: overlapping saves complete, a saved cache reloads, and a failed
  replacement leaves no temporary file.
