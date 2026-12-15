# Cloud runners first, this PC last

## What it does for the person

CI jobs build on free cloud runners while their free minutes last, and fall
back to the runners of this PC after that. The PC stays free for work. The
status page shows where each job built: this PC, Oracle, Blacksmith or
GitHub.

## User flows

1. A push starts a workflow. Each job asks for the runner in the repo
   variable `CI_RUNNER` (light jobs), `CI_HEAVY_RUNNER` (Gradle, Cargo,
   Tauri builds) or `CI_WINDOWS_RUNNER` (jobs that build on Windows).
2. The router on the status page server sets the variables once a minute,
   in the order Blacksmith, Oracle, GitHub, this PC:
   - **Light** Blacksmith 2 vCPU while its minutes last, else the Oracle
     runner when it is online, else `ubuntu-latest` while the GitHub minutes
     last, else `[self-hosted, local]`.
   - **Heavy** Blacksmith 4 vCPU, else `ubuntu-latest`, else
     `[self-hosted, heavy]`. Oracle is skipped: Android doesn't build on ARM.
   - **Windows** Blacksmith 2 vCPU Windows, else `windows-latest`, else
     `[self-hosted, Windows]`. A heavy job on this lane picks
     `[self-hosted, heavy]` itself when the lane is on the PC.
3. A job that waits on Blacksmith for over 5 minutes means Blacksmith is
   missing or down. The router turns Blacksmith off for an hour, sends both
   lanes to this PC, cancels the run and starts it again.
4. The Runs table and the Running now card name the machine of each job.
   The Cloud card shows the routes, the Blacksmith and GitHub minutes of the
   month and the Oracle runner state.

## How it works: modules, files, data

- **Variables** `CI_RUNNER` and `CI_HEAVY_RUNNER` hold a JSON label list in
  each private repo. GitHub Free hides org variables from private repos, so
  the router writes a copy into each one when the route changes and checks
  them every 30 minutes. A workflow reads one with a fallback, so a repo
  builds on this PC until the router sets them:
  `runs-on: ${{ fromJSON(vars.CI_HEAVY_RUNNER || '["self-hosted","heavy"]') }}`.
- **Where a job ran** `status/runner-kind.ts` reads the job's runner name and
  labels: a runner folder of this PC, `oracle`, `blacksmith-*`,
  `GitHub Actions *`, or another self-hosted runner.
- **Blacksmith minutes** `status/blacksmith-usage.ts` reads each finished run
  of the month once and keeps the counted minutes in
  `dashboard/cloud-usage.json`. A job counts its minutes rounded up, times
  its vCPU count over 2, as Blacksmith bills. The file starts over each
  month. A count runs every 15 minutes and reads only the runs created since
  the last full count, less 12 hours, so it costs about 50 calls. A failed
  count waits the full 15 minutes too. The whole month at each minute drained
  the 5000 calls an hour of the token on 2026-11-26.
- **Blacksmith on** the router uses Blacksmith only when the Blacksmith app is
  installed in the org, seen through `GET /orgs/{org}/installations`.
- **Budget** `BLACKSMITH_BUDGET` in `.env.local`, 2700 of the 3000 free
  minutes by default. Blacksmith bills past 3000, so the margin covers jobs
  still running at the switch.
- **Oracle** `runner/oracle.sh <user@host>` installs a runner on an Oracle
  Always Free ARM VM over SSH, with the labels `self-hosted, Linux, ARM64,
  oracle`. The PC asks GitHub for the registration token, so the VM needs
  no GitHub login.
- **Router** `status/cloud-route.ts` picks the routes from the state, and
  `status/cloud-router.ts` runs it each minute beside the cancel sweep, sets
  the variables that changed and logs each switch to `dashboard.log`.

## Limits

- **Jobs that stay** a job that needs Windows, the phone, the emulator, the
  NAS or files on this PC keeps its fixed labels.
- **Android on Oracle** Google ships no ARM Linux build tools, so Android
  builds take the heavy lane, which skips Oracle.
- **Count lag** a job counts once its run finishes. Several long jobs at the
  switch can go a few minutes past the budget, which the margin absorbs.
- **Oracle signup** needs a card and a free VM, which a person creates.
- **Cold runners** a cloud job starts without the PC caches, so it installs
  its tools and packages each time.

## Changes

### 2026-11-02 Route builds to Oracle and Blacksmith first

- **Why** local builds load the PC. The person asked to build on Blacksmith
  or Oracle while their free limit lasts, then on this PC, and to see in the
  launcher where each build runs.
- **Changes** `status/runner-kind.ts`, `status/cloud-route.ts`,
  `status/blacksmith-usage.ts`, `status/cloud-router.ts`, a Cloud card, a
  machine name on each run and live job, jobs read for finished runs too,
  `runner/oracle.sh`.
- **Steps** this spec, the runner kinds and the Where column, the router and
  its card, the Oracle script, then the docs.
- **Docs** `docs/features.md`, `docs/architecture.md`, `README.md`,
  `CHANGELOG.md`.

### 2026-11-02 Repo variables in place of org variables

- **Why** the first Blacksmith run still built on the PC. GitHub Free hides
  org variables from private repos, so `vars.CI_RUNNER` read empty and the
  fallback won.
- **Changes** `status/cloud-router.ts` writes both variables into each
  private repo that isn't archived, on a route change and every 30 minutes.
- **Docs** `README.md`, `docs/features.md`, `docs/architecture.md`,
  `CHANGELOG.md`.

### 2026-11-03 Blacksmith, Oracle, GitHub, then the PC, for every pipeline

- **Why** the person asked for one order across all projects: Blacksmith,
  then Oracle, then the GitHub runners, and the PC only once all of them run
  out. Blacksmith used 2059 of its 2700 minutes in two days.
- **Changes** `status/cloud-route.ts` picks three lanes in the new order,
  `status/github-usage.ts` counts the GitHub minutes of the private repos
  from the billing API (Linux 1x, Windows 2x, macOS 10x) and stops at
  `GITHUB_BUDGET`, 1800 of 2000 by default. `status/blacksmith-usage.ts`
  counts a Windows job at its full vCPU count. The router writes
  `CI_WINDOWS_RUNNER`, and the Cloud card shows the third lane and the
  GitHub minutes.
- **Workflows** the jobs held on the PC move to a lane: the Android builds
  of lumiere-player and guitar-upscale to the heavy lane, the Windows builds
  of reddit-desk and memories and the check of agent-skills-private to the
  Windows lane. `translate` of guitar-upscale stays on the PC, since it runs
  the Claude Code login there.
- **Docs** `README.md`, `docs/features.md`, `docs/architecture.md`,
  `CHANGELOG.md`.

### 2026-11-03 GitHub minutes counted org-wide, with a margin

- **Why** GitHub canceled 4 skyaltar Release jobs on `ubuntu-latest` after 8
  to 12 minutes. The billing summary showed about 1930 of the 2000 free
  minutes used (Linux 1338, Windows 256 x2, macOS 8 x10), while the router
  counted only the private repos, 1266, and kept GitHub. It reverted the
  hand-set `["self-hosted","heavy"]` within minutes.
- **Count** the router counts the minutes of every repo in the billing API,
  Windows x2 and macOS x10, since the summary GitHub cancels by holds them
  all. It adds the minutes of the jobs running now on GitHub runners, since
  the billing API lags by hours.
- **Margin** the stop is `GITHUB_FREE` (2000) less `GITHUB_MARGIN` (300), so
  a few 30 minute Gradle builds that start under it still finish. Past it,
  the heavy lane goes to `[self-hosted, heavy]` and the light lane to
  `[self-hosted, local]`. `GITHUB_BUDGET` goes.
- **Cloud card** shows the minutes of finished and running jobs against the free 2000,
  and the stop.
- **Test** `cloud-route.test.ts` covers the count with the multipliers, the
  running jobs and the switch to the PC at the stop.
- **Docs** `README.md`, `docs/features.md`, `docs/architecture.md`,
  `CHANGELOG.md`.

## 2026-11-13 The Oracle VM gets created by a script

The VM launch of 2026-11-04 ran from a chat session and stopped with it. Sydney had no free A1 host, so no VM came up.

- **Script** `runner/oracle-vm.sh` finds or creates the `ci-runner` VM through the `oci` CLI, then runs `oracle.sh` on it.
- **Retries** every 3 minutes it asks for 4 OCPU and 24 GB, then 2 OCPU and 12 GB, for 72 hours by default.
- **Detached** the PC starts it as its own process, so it outlives the session. The log goes to `%TEMP%oracle-vm.log`.
- **Docs** `README.md`, `docs/features.md`, `CHANGELOG.md`.

## 2026-11-14 Light Windows jobs leave the heavy queue

- **Why** on 2026-11-13 the keeppad JS bundle check waited 197 minutes and
  the 2 heavy runners queued Gradle releases for up to 270 minutes. The
  Windows lane fell back to `[self-hosted, heavy]`, so light Windows jobs
  waited behind the Gradle builds.
- **Route** the Windows lane falls back to `[self-hosted, Windows]`, any of
  the PC runners.
- **Heavy jobs** the Tauri build of memories and the Cargo jobs of
  reddit-desk ask for `[self-hosted, heavy]` when `CI_WINDOWS_RUNNER` names a
  self-hosted runner, and take the lane as it is in the cloud.
- **Test** `cloud-route.test.ts` checks the new PC fallback.
- **Docs** `README.md`, `docs/features.md`, `CHANGELOG.md`.

## 2026-12-04 The Oracle runners keep their disk free

- **Why** the 96 GB disk of the `ci-runner` VM filled on 2026-12-04: 59 GB
  of old checkouts in the two `_work` folders and 4 GB of `_diag` logs. The
  Checks of chatgpt-auto-continue failed in mise and Playwright with "No
  space left on device". The Oracle runners had no clean hook, unlike the
  Windows runners.
- **Hook** `runner/clean-work.sh`, the Linux twin of `runner/clean-work.ps1`,
  runs as the job started hook of each Oracle runner. It removes a repo
  folder of its own `_work` unused for `RUNNER_CLEAN_DAYS` days, 3 by
  default, and `_diag` logs older than 2 days.
- **Low disk** under `RUNNER_CLEAN_MIN_FREE_GB` free, 25 by default, it keeps
  only the current checkout, empties the mise and npm download caches,
  prunes the pnpm store and the uv cache, and drops `setup-*` tools unused
  for a day. The installs jobs run from stay.
- **Install** `runner/oracle.sh` copies the hook to
  `~/actions-runner/hooks/clean-work.sh` and sets
  `ACTIONS_RUNNER_HOOK_JOB_STARTED` in each runner's `.env`, on registered
  runners too. A runner restarts for it only once its job ends.
- **Chromium** with the disk free, the same Checks stopped on "Host system is
  missing dependencies to run browsers". `runner/oracle.sh` now installs the
  libraries Playwright's Chromium needs, since jobs run without sudo.
- **No restart** `runner/oracle.sh` sets `NEEDRESTART_SUSPEND=1`: on
  2026-12-04 needrestart restarted the runner services after its apt install
  and killed a running Checks job.
- **Test** `dashboard/status/clean-work-sh.test.ts` runs the hook on a temp
  runner folder on Linux.
- **Docs** `README.md`, `docs/features.md`, `AGENTS.md`, `CHANGELOG.md`.

### 2026-12-09 Daily upgrades leave the Oracle runners running

- **Why** at 06:36 UTC on 2026-12-09 the daily `apt-daily-upgrade` run on the
  Oracle VM restarted `actions.runner.workbench-soft.oracle-1` mid-job and
  cancelled `chatgpt-auto-continue` acceptance run 48244532234.
  `NEEDRESTART_SUSPEND=1` covered only the install of `runner/oracle.sh`.
- **Change** `runner/oracle.sh` writes
  `/etc/needrestart/conf.d/50-actions-runner.conf`, which sets
  `override_rc` to 0 for `actions.runner.*`. needrestart then lists the
  runners after an upgrade and leaves them running. The runner restart in
  `use_hook` already waits for an idle runner, and a later rerun of the
  install picks up new libraries the same way.
- **Docs** `CHANGELOG.md`.

### 2026-12-14 Separate Blacksmith minute calculation

- **Why** the billing calculation shares a module with GitHub reads and disk writes. Tests should exercise the calculation without those dependencies.
- **Changes** move the month, look-back window and weighted job minutes into `status/blacksmith-accounting.ts`. Keep the existing exports, ledger format, request limits and failure behavior.
- **Checks** cover Linux and Windows weights, rounding, missing times and UTC month boundaries.
- **Docs** update the architecture notes and changelog. No user-facing feature changes.

### 2026-12-15 Central cloud provider controls

- **Default** Blacksmith MUST be paused unless explicitly enabled. Oracle
  MAY remain enabled by default. A missing organization policy MUST use
  those defaults; an unreadable or malformed policy MUST pause both.
- **Controls** the Local CI Cloud runners card MUST expose separate,
  reversible Blacksmith and Oracle controls. Their desired states MUST be
  stored together in the GitHub organization Actions variable
  `LOCALCI_CLOUD_PROVIDERS`, not on one PC. A successful save MUST read back
  the policy and distinguish it from the routes last applied by the leader.
- **Routing** the active router MUST reread the policy each tick, skip
  disabled providers in all three lanes, and update the private-repo runner
  variables. Blacksmith MUST NOT be selected with unknown usage, a failed
  policy read or a suspended installation. Errors MUST remain visible.
- **Pause** active and queued Blacksmith jobs known to the router MUST be
  cancelled when Blacksmith is disabled, without automatically retrying them
  on Blacksmith. Oracle jobs already running MAY finish. Provider settings,
  runner registrations and credentials MUST remain intact.
- **Limits** the routing policy is not a provider-side spending cap.
  Existing hard-coded runner labels, external AI services, an offline router
  and inaccessible GitHub repositories require separate verification.
- **Checks** exercise default, explicit enable/disable, unavailable policy
  and the fallback routes, plus keyboard and narrow-screen controls.
- **Docs** `README.md`, `docs/features.md`, `docs/architecture.md`,
  `docs/user-flows.md` and `CHANGELOG.md`.
