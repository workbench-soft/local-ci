# Features

## Mac setup

`install.sh` gives a Mac the Homebrew tools, mise, Oh My Zsh, the git config,
the `workbench-soft` repos, the VS Code extensions, the Claude memory and the
MCP config. A second run skips what is already there. A tool or an app installed
by hand or by IT stays, and the run lists what it skipped at the end. One line
in the README sets up a fresh Mac or Windows PC.

Spec: [mac-setup](../specs/mac-setup.md), [python-setup](../specs/python-setup.md).

## Windows setup

`install.ps1` gets the same tools through winget and npm.

- **Skipped** the Mac only pieces: Oh My Zsh, Maccy, gh-review-notify,
  terminal-notifier and twg.
- **Repos** land in `WBS_ROOT`, by default the folder that holds the
  `local-ci` clone.
- **Python** mise installs 3.15, and `python3` runs it as on the Mac. Without
  that, `python3` reaches the Windows Store stub and fails.
- **Rust cache** sccache wraps rustc, so a new worktree reuses the crates
  another one compiled. The Mac gets it too.

Spec: [windows-local-ci](../specs/windows-local-ci.md), [rust-compile-cache](../specs/rust-compile-cache.md).

## Self-hosted CI runner

`runner/install.sh` and `runner/install.ps1` make the machine a GitHub Actions
runner for `workbench-soft`. Private repos then build on it for 0 minutes.

- **Labels** the Mac gets `macOS, ARM64, android`, and Windows gets
  `Windows, X64`.
- **Shared label** both get `local`, for jobs that can run on either machine.
- **Limit** the Mac runner works only while the user is logged in. The
  Windows runner starts at boot.
- **Several runners** a runner takes one job at a time. `RUNNER_COUNT` sets
  how many runners the machine gets: 4 on Windows and 1 on a Mac by default.
  On Windows the count stays in `~/actions-runner/runner-count` for the next
  run, and a lower count removes the extra runners.
- **Limit** extra runners speed up only work split into jobs. Jobs at the
  same time share ports, the Android emulator and the Gradle cache.
- **Heavy lane** on Windows the first 2 runners also carry the `heavy`
  label. Jobs that build with Gradle, Cargo or Tauri ask for it, so at most
  2 of them run at once and each gets the CPU it needs. `RUNNER_HEAVY_COUNT`
  changes the number. A heavy job runs below normal CPU priority, so it
  takes only the CPU that light jobs leave free.
- **Action cache** the runners share a folder of action zips, filled by
  `runner/cache-actions.ps1` through the GitHub API, so the "Set up job"
  step copies an action in place of downloading it. codeload.github.com gave
  8 runners 10 KB/s and the downloads timed out.
- **Shared tool cache** the runners of a machine keep `setup-*` downloads in
  `~/actions-runner/_tool`. Node of one version downloads once for all of
  them.
- **Shared pnpm store** every job installs from the machine's pnpm store,
  so a package downloads once for all runners and runs. On Windows the runners
  use `C:\ci\_pnpm-store` and copy from it, so a delete of an old checkout
  can't fail a read with `EBUSY`.
- **Android SDK** on Windows the runners build with the SDK in
  `C:\Android\Sdk`. `runner\install.ps1` copies it there from
  `%LOCALAPPDATA%\Android\Sdk` on the first run and installs the parts the
  apps need. A packaged app such as Claude Desktop writes `%LOCALAPPDATA%`
  into its own folder, so an SDK there is incomplete for the runners.
- **Defender exclusions** on Windows Defender skips the runner folders, the
  repos in `DEV_DIR`, the package caches, the Android SDK and the emulators. `windows\defender-exclusions.ps1`
  holds the list and runs alone. `RUNNER_DEFENDER_EXCLUSIONS=off` skips it.
- **Limit** Defender then skips the code that jobs and local builds write.
- **Install log** on Windows the admin window of `runner\install.ps1`
  stays open on an error, and each run writes `~/actions-runner/install.log`.
  The window that Apply on the status page opens does the same.
- **Long paths** git and Windows accept paths over 260 characters, so a
  checkout can delete a deep `node_modules` or build cache.
- **Work folder clean** the Windows hook uses a process-scoped RemoteSigned
  policy without changing the machine policy. Before each job a runner
  deletes its own repo
  checkouts unused for 3 days, and all but the current one when the drive
  has under 100 GB free, so `C:\ci` stops filling the disk.
- **Clean by hand** `CLEAN-CI.cmd` in the repo root empties `C:\ci` at once.
  The runners pause for a few seconds, and the delete runs in the background.
- **uv cache stays small** the update task prunes the uv cache once a week,
  at a moment when no program runs from it. The old cache reached 86 GB.
- **Free C:** `scripts\person-steps\free-c-drive.ps1` deletes the stale
  build folders of the org PC, and leaves each one a runner or a running
  program still uses.

Spec: [ci-runner](../specs/ci-runner.md).

## Start button

`START.cmd` in the repo root runs the newest release of the CI with a double
click, then opens `http://localhost:4280`.

- **Newest release** it runs the same `windows\update.ps1` as the update task.
  On another branch, or when the move fails, it goes on with the code on disk.
- **Install** when the page or runner code changed, it runs
  `dashboard\install.ps1` or `runner\install.ps1`, which ask for admin.
- **Waits** while the update task installs, so two builds don't run at once.
- **Update task** adds `local-ci update` when it is missing.

- **Starts** each `GitHub Actions runner` task and the `local-ci dashboard`
  task that isn't running.
- **Restarts** each runner GitHub shows offline 10 minutes after its task
  started.
- **Admin** asked for when Windows refuses to start a task, or when a runner
  needs a restart, since ending its listener takes admin.
- **Limits** Windows only. A new PC runs the install scripts first.

Spec: [ci-status-page](../specs/ci-status-page.md).

## Cloud runners first

CI jobs build on enabled cloud providers, then GitHub runners within their
free allowance, then on this PC. Blacksmith is paused by default.
The Cloud runners card has independent organization-wide Blacksmith and
Oracle controls. A failed policy read pauses both. The active server applies
saved settings; pausing Blacksmith cancels known active Blacksmith jobs.
These controls do not suspend external provider accounts or stop charges directly.

- **Light jobs** lint and tests go to Blacksmith 2 vCPU, else to the Oracle
  VM when its runner is online, else to `ubuntu-latest`, else to
  `[self-hosted, local]`.
- **Heavy jobs** Gradle, Cargo and Tauri builds go to Blacksmith 4 vCPU,
  else to `ubuntu-latest`, else to `[self-hosted, heavy]`. They skip Oracle,
  since Google ships no ARM Linux build tools.
- **Windows jobs** go to Blacksmith 2 vCPU Windows, else to
  `windows-latest`, else to `[self-hosted, Windows]`, any of the PC runners.
  A Tauri or Cargo job on this lane asks for `heavy` itself when the lane
  points at the PC.
- **Switch** the status page server sets `CI_RUNNER`, `CI_HEAVY_RUNNER` and
  `CI_WINDOWS_RUNNER` in each private repo when the route changes, and checks
  every repo each 30 minutes. GitHub Free hides org variables from private
  repos. A workflow that reads them falls back to the PC labels while they
  are unset.
- **Budgets** the page counts the Blacksmith minutes of the month, a job's
  minutes rounded up times its vCPUs over 2, or its full vCPUs on Windows,
  and stops at 2700 of the 3000 free ones. It reads the GitHub minutes of every
  repo from the billing API, Windows x2 and macOS x10, adds the jobs running
  on GitHub now, and stops at 1700, 300 short of the free 2000.
  `BLACKSMITH_BUDGET`, `GITHUB_FREE` and `GITHUB_MARGIN` in
  `dashboard\.env.local` move the stops.
- **Stuck** a job queued on Blacksmith for 5 minutes turns Blacksmith off for
  an hour. Its run gets cancelled and starts again once, on the next runner
  in line.
- **Cloud card** on the status page: the runner of each lane, the Blacksmith
  and GitHub minutes used with a bar each, the Oracle runner state, and when
  the router last checked.
- **Oracle VM** `./runner/oracle-vm.sh` creates the VM and retries every 3
  minutes while Sydney has no free A1 host, for 72 hours by default.
- **Oracle setup** `./runner/oracle.sh ubuntu@<vm address>` installs 2
  runners with the `oracle` label on the VM over SSH. The PC asks GitHub for
  the registration token.
- **Oracle disk** before each job `runner/clean-work.sh` removes the runner's
  checkouts unused for 3 days and `_diag` logs older than 2 days. Under 25 GB
  free it keeps only the current checkout and empties the download caches.
- **Limits** the router runs only while the PC is on, and the variables keep
  their last value. A job that needs the phone, the emulator, files or a login
  on this PC keeps its fixed labels. The GitHub billing API lags by hours, so
  the 300 minute margin and the running jobs cover that. A cloud job starts cold and installs its
  tools each time.

Spec: [cloud-runners](../specs/cloud-runners.md).

## CI status page

The Windows Checks workflow emits formatter repair evidence in Bash and still
blocks publication when formatting fails.

`http://localhost:4280` shows the local CI at a glance. `dashboard\install.ps1`
sets it up. The page starts with Windows and opens in the browser after the
install build and at each logon. The tab and the Startup shortcut show its
icon: a white loop arrow round a check on a teal to violet gradient.

- **In the launcher** the CI tab of the Workbench launcher shows the same
  page. Only the launcher on `http://127.0.0.1:47821` may frame it, and other
  sites get a blank frame.
- **GitHub limit** agents share the page's gh token, so the page keeps its
  calls low. Each read sends its ETag, and an unchanged answer costs nothing.
  A run's jobs keep their own cache instead: a running build's for a minute,
  a waiting build's until the run changes.
  JSON reads parse cached text directly without rebuilding an HTTP response;
  callers still receive a fresh parsed value on each read.
  It reloads every 20 s while a tab is open and every 60 s with none, the
  cancellation sweep included. The jobs of finished runs stay in
  `finished-jobs.json`, so a restart doesn't read them again. Below
  half of the 5000 calls an hour, it reloads every 2 minutes and the run
  history and billing counts wait for the reset. The history reads jobs only
  while half the quota is left, 10 per 10 minutes. `dashboard.log` gets a line
  every 10 minutes with the calls paid by kind and the quota left; a call
  GitHub refused at 0 left isn't counted. A hard cap holds all the pages to
  10% of the quota hour, spread over it: 8% on the PC that runs the org
  loops, 2% on each other one, and an eighth of that at once for the first
  load. Below half the quota left the page reads none. Past the cap a read
  shows its last answer; cancels and reruns still go within the transport limit. The ETag answers
  and the hour's spend stay in `github-cache.json`, so a restart pays only
  for what changed. Each dashboard process also limits HTTP starts to 80
  read points and 100 total points per rolling minute (writes cost five),
  with at most four active slots, priority for waiting writes, and a 20 s
  queue timeout. Conditional reads count too. An explicit primary or
  secondary rate limit stops new reads and writes until the server's reset
  or Retry-After, or at least one minute without either. A held cached read
  still uses its last answer; an uncached operation reports 429. Cleanup inventory also requires a fresh
  GitHub response or server-confirmed 304; it never uses held stale data to
  prepare deletions. The log
  records all HTTP starts, held attempts, throttles and peak active slots.
- **One PC for the org** the cancellation sweep, the cloud router, self-heal
  and the Play tick run on the PC that holds the `LOCALCI_LEADER` org
  variable. It renews the lease every 4 minutes, and another PC takes it
  once it lapses for 6. The self-healing card on the other PCs says "Runs on"
  and the PC name. A token without `admin:org` runs them on every PC as before.

- **Look** the house look of the Workbench Soft tools, the tokens of Archon,
  in light and dark. A top bar holds the name, the Status and Trends tabs,
  the machine pick and the refresh time.
- **Verdict** the band at the top answers one question. CI is fine in green,
  CI is building in the accent, CI needs a hand in amber when a newest run
  failed or a job waits over 10 minutes, and CI is down in red when a runner
  of this PC is stopped, no runner is online, a runner sits idle while a job
  it fits waits, or GitHub is out of reach. The line under it counts jobs on
  this PC, on other runners and waiting on GitHub. Beside it: Building now,
  Waiting, Failed in the last 24 h, and the failed share of 7 days with a 14
  day line and the change on the 7 days before.
- **Needs a hand** the card under the band gives Copy the start command for
  a Ready runner task with no detected listener or worker. Other missing or
  conflicting task states get diagnostic guidance. It gives Rerun build,
  Retry failed jobs and Open the log line for
  a failed newest run, and Open the run for a long wait. An idle runner with
  a matching waiting job gets guidance to compare Runners → Details with
  Running now and inspect its logs. Starting an already-running task cannot
  restart it. With no problem the card says so and what will show up there.
- **Release recovery** a green callback that skipped publishing leaves the
  failed build in Needs a hand. Only a successful publication for that build
  and branch, or a successful new build, resolves it. A cancelled callback
  keeps the failure visible and automatic retries stopped. LocalCI's guarded
  publication step counts only when it actually succeeds.
- **Running now** one list: jobs on this PC, in the cloud, then waiting. A
  row shows the repo, the workflow, where it builds or what it waits for, the
  step, a bar and the time left, with Stop and Purge. The runners of this PC
  follow as chips: building, idle or stopped.
- **Progress** a running job gets a bar with its step, such as
  `step 4 of 9: Build`, and `about 3 min left`. The time comes from the
  same job in the 10 latest finished runs of its workflow. A successful job
  counts its full time. A cancelled or failed one counts as at least the time
  it ran, so 3 jobs cancelled at 10 min give 10 min. Each new run pushes the
  oldest out, so more fast runs lower the time and more slow ones raise it. A
  job past that time turns yellow and says how long over. A workflow with no
  finished run yet fills the bar by finished steps.
- **Runners** a card beside Cloud runners with one entry per runner of the
  org. Each entry says Idle, Building, Stopped or Offline, whether it lives on
  this PC or another machine, and the job it builds, linked to the log, or
  when its last job started. An entry whose sides disagree shows a hint on
  what to check. Details folds the boot task, the state on this PC and on
  GitHub, and the labels. Each machine, last 14 days, gives the runs, the
  failed share with a bar, the build time and the wait.
  The card calculates only machine rows, without building the full Trends report.
  Machine rows collect counts and timing samples directly, without creating
  a temporary pair for each run and machine.
- **Runner count** on Windows the top of the Runners card has a field for
  the number of runners and the count this PC suits, such as
  `16 logical processors and 31 GB of memory suit 4 runners`. Use 4 fills the
  field with it. Apply runs `runner\install.ps1` as admin in a window on the
  desktop, which adds or removes runners. A runner on a job leaves once the
  job ends. The suggestion is 1 runner per 4 logical processors and per
  4 GB of memory past 8 GB, and heavy Gradle builds may want fewer.
- **Limit** Apply needs a person logged on, and one run of
  `runner\install.ps1` after this change to add the task it starts. Mac
  runners change only through `RUNNER_COUNT`.
- **Colors** each color means one thing, and a key in Housekeeping says it:
  green worked, red broke, gray stopped or not needed, blue builds, yellow
  waits or looks worse. Red marks errors only. A released app or a deployed
  site gets a green row with a solid green chip. A cancelled run reads
  `stopped` and a skipped one `not needed`, both gray, each with a hover
  line on why.
- **Machine filter** chips in the top bar show one machine: This PC, Oracle,
  Blacksmith or GitHub, or All. The pick sits in `?machine=` and a cookie,
  so it stays on each tab. Runs, releases, sites, live jobs, runners and
  trends keep what touched that machine. The verdict counts every machine.
- **Machine** each run names the machines of its jobs: This PC blue, Oracle
  teal, Blacksmith purple, GitHub pink. A queued run names the machine
  it waits for, and the hover says built, builds or waits. The Cloud filter
  picks runs with a cloud job, and search finds a machine name. The live
  jobs say `Blacksmith: <runner>` or `waits for This PC: self-hosted, heavy`.
- **Runs** the latest 5 runs of each org repo and every unfinished one, with
  an icon for the result and for the place. An unfinished run says where it builds: Building on this
  PC, Queued on GitHub or Building in the cloud. A finished run shows
  only its result. Each place label and chip explains itself on hover.
  Filter chips pick one of those places, failed or passed. A search box
  matches repo, workflow and branch. A click on a column head sorts by it. The
  table stops at 70% of the window height and scrolls, with its head row
  pinned.
- **Took** how long the run took, from its start on GitHub to its end. A run
  that builds counts up to now, and a queued one says "in queue". The time
  includes the wait for a runner after the start. A click on the time opens
  a row with each job and step, its time and a bar in scale with the longest
  step. The row of an unfinished run updates on each refresh.
- **Stop and Purge** buttons on each run and each live job. Stop cancels the
  run on GitHub. The button reads Stopping at once, then Stopped when GitHub
  ends the run, and stays disabled the whole time. Purge asks to confirm, force cancels the run and deletes it
  with its logs and artifacts. A finished run gets Purge only. A job's
  buttons act on its whole run, since GitHub cancels runs only.
- **Stop or Purge** Stop force cancels: the run ends as cancelled and stays
  in the history. It skips steps with `if: always()`, so the runner takes the
  next job as soon as the run ends. A queued run gets Stop too, so it leaves
  the queue before a runner takes it. Purge is for a run you want gone: it
  force cancels, then deletes the run with its logs and artifacts. Its row
  turns gray the moment Purge starts.
- **Purge all** a button in the Latest runs toolbar with the count of runs
  the filter and search match, past the 60 rows the table shows too. It asks
  to confirm, grays each row it purges, and purges 5 at a time. The table
  holds the latest 5 runs of a repo, so it goes on with the older runs that
  show next, until the filter and search match none. Then it shows how many
  it purged and the first error. A run that won't stop within 60 seconds
  stays.
- **Old runs die** the page server stops replaced runs and releases whose
  Checks failed. The Build cancellation section below has the rules.
- **Stale page** when refreshes hang for 45 seconds, the refresh time in the
  top bar turns red and says when the page last updated. A stopped server
  shows the browser's error page instead, since Next reloads the tab. A
  hidden tab skips its refreshes.
- **Instant tabs** a click on Status or Trends marks the tab and
  shows gray cards in its shape at once, until the server sends the page.
- **Localhost only** the page answers on `localhost`, `127.0.0.1` and `[::1]`
  and refuses any other host name with 421. Other sites can't frame it.
- **Release** the Release column links to the release a run published, on the
  one run of its repo that ended nearest to it.
- **Apps and sites** live in Archon, the launcher in `workspace`. A line
  in Housekeeping points to its Apps and Sites pages.
- **Cancel reason** a run stopped by Local CI says why in Cancellation
  history, with links to the causing run, commit and PR. The reasons come from
  `dashboard\cancel-reasons.jsonl`, where each force cancel lands with its
  words, from Stop and Purge or from the sweep.
- **Failed step** a failed run names its failed job and step under the
  result, linked to that job's log.
- **PR and branch** the branch of a run is a link. The PR column links each
  PR of the run by its number, sorts by it, and search finds `#number`.
  GitHub gives no PR for pushes to the default branch or for PRs from forks.
- **Limits** a job counts as local when its runner name matches a runner
  folder of this PC, so the this PC checks need Windows. After a new gh login,
  run the install script again.

Spec: [ci-status-page](../specs/ci-status-page.md).

## Build cancellation

GitHub cancels the older run of a branch when a newer push starts the same
workflow. Every 10 seconds the page server stops the runs GitHub leaves.

- **GitHub first** Checks and Release set `concurrency` with
  `cancel-in-progress: true`, so the cancel works with the PC off. The page
  server then links the newest eligible different-commit run within five
  minutes before cancellation. A later push cannot hide that evidence.

- **Replaced** on `main` an unfinished run stops when a newer run of the same
  repo, workflow and branch builds a different commit. A gate the newer
  commit skips, such as a path-filtered one, finishes. On a PR or feature
  branch a newer commit stops each workflow of the older one. Each PR
  keeps its own scope, so a fork with the same branch name stops no build.
- **Failed Checks** a failed Checks run, or a failed checks job inside a
  release workflow, stops the releases of the same repo, branch and commit.
- **Kept** a closed PR and a rerun of the same commit keep building. On
  `main` a `workflow_run` run stops only for a callback of a newer commit.
- **In the queue** a run that waits for a runner stops the same way.
- **Through an update** the old page keeps cancelling while the new one
  builds. The update task starts a page that died within 5 minutes.
- **Refused** a stop GitHub refuses waits 20 s, then 40 s, up to 5 minutes
  before each next try.
- **History** each cancel is saved to `dashboard\cancel-reasons.jsonl` before
  the GitHub call, with the causing run, commit and PR. Cancellation history
  on both tabs links them with the result of the request.
- **Off** `CANCEL_SUPERSEDED=off` in `dashboard\.env.local` turns it off, and
  a rerun of the install script keeps that line. `pnpm dev` doesn't cancel.

- **Release independence** a failed check never cancels a release for the same source.

Spec: [build-cancellation](../specs/build-cancellation.md).

## Releases

- **This repo** a tagged release follows each push to `main` once its Checks
  pass, on the [Releases page](https://github.com/workbench-soft/local-ci/releases).
- **Apps** Archon builds, installs and releases each app from its Apps tab.
- **Storage cleanup** Clean old APK releases & artifacts on the Status tab
  previews, then deletes after a confirm, finished Actions artifacts and all
  but the newest APK release of each app.

Spec: [releases](../specs/releases.md).

## Sites

- **Moved** Archon deploys each site from its Sites tab, from this PC or on
  CI. The status page no longer lists sites.

Spec: [site-deploy](../specs/site-deploy.md).

## CI trends

- **Where** the Trends tab of the status page, `http://localhost:4280/?tab=trends`.
- **Tiles** runs, the share that failed, the median build time and the median
  wait for a runner, each against the period before.
- **Charts** runs a day by result, then the build time and the wait for a
  runner a day, as the median and the slowest tenth. A hover shows the day.
- **Tables** each workflow with its failures and build times, each machine,
  and the steps that fail most, with a link to the last failed job.
- **Filter** one repo, and 7, 30 or 90 local calendar days. Clock changes
  leave each date represented once in the charts and period comparisons.
- **In each card** each run in Latest runs says the usual time and marks one slower than 9 in 10. The
  Runners card gives each machine's runs, failures, build and wait over 14
  days. The Trends tab link counts the failed share of the last 7 days
  without sorting build times. Workflow cards collect counts and sort build
  times once for both the median and p90. Each line opens the Trends tab of its repo.
- **Free** the page reads the GitHub API with its own token and keeps 90 days
  in `dashboard\run-history.json`. No account or service. Malformed saved
  records start a fresh backfill.
- **Limits** the machine, the failed step and the wait come from the jobs of
  the last 14 days only.

- **Large histories** group runs by workflow, machine and failed step without
  copying the accumulated group on each run. Index runs by local day once
  for the charts and period comparisons.

- **Chart percentiles** sort each set of samples once for its median and p90.
- **History refresh** parse each run date once before sorting the retained runs.

Spec: [ci-trends](../specs/ci-trends.md).

## Updates by themselves

- **What it gives** the Windows PC installs each release within minutes of the merge. The status page and the runners get the new code with no `git pull` by hand.
- **Where** the `local-ci update` task in Task Scheduler, added by the first double click on `START.cmd`. `~/.local-ci/update.log` lists each install.
- **Limits** it runs only while the person is logged in, and only on the default branch. An edited file such as `TODO.md` waits in the stash during the move. The task also restarts each runner GitHub shows offline 10 minutes after its task started. The Mac and the dev tools of the root `install.ps1` still update by hand.

Spec: [auto-update](../specs/auto-update.md).
