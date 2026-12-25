# Self-hosted CI runner

## What it does for the person

`runner/install.ps1` on Windows and `runner/install.sh` on a Mac register the
machine as GitHub Actions runners for `workbench-soft`. CI of the org repos
then builds there for 0 minutes. A runner takes one job at a time, so a
machine with several runners builds several jobs at once.

## User flows

1. The person runs `.\runner\install.ps1` or `./runner/install.sh`.
2. The script downloads the latest runner and checks its SHA256.
3. The script registers each runner that is missing, then starts each one.
4. GitHub hands each queued job to a free runner.

## How it works: modules, files, data

- **Count** `RUNNER_COUNT` sets how many runners the machine gets. On
  Windows the script saves it in `~/actions-runner/runner-count`, and a run
  without `RUNNER_COUNT` reads that file. The default is 4 on Windows and 1
  on a Mac.
- **Count from the page** on Windows the Runners card of the status page
  has a field for the count and the recommended count for this PC. Apply
  writes `runner-count` and starts the task
  `GitHub Actions runner count (<org>)`, which runs the script as admin in a
  window on the desktop.
- **Folders** the first runner sits in `~/actions-runner/<org>`, as before.
  Runner `n` sits in `~/actions-runner/<org>-<n>`.
- **Names** the first runner takes the machine name. Runner `n` takes
  `<machine>-<n>`.
- **Priority** the boot task runs at priority 4, normal. `Runner.Listener`
  and `Runner.Worker` start above normal through their `PerfOptions` key, so
  a busy PC can't starve their GitHub polls.
- **Windows start** each runner gets a boot task. The first is
  `GitHub Actions runner (<org>)`, runner `n` gets
  `GitHub Actions runner (<org> <n>)`.
- **Mac start** each runner gets its own launchd service from `svc.sh`.
- **One download** the archive downloads once and unpacks into each new
  folder. One registration token registers them all.
- **Labels** every runner on a machine has the same labels, so any of them
  takes a job.
- **Drive** on Windows `RUNNER_WORK_ROOT` names the work root, and `C:\ci`
  is the fallback. The work root, the tool cache, the Gradle home and the
  pnpm store MUST sit on an SSD. On the org PC that is C:, since D: is a
  hard disk on USB.
- **uv cache** `UV_CACHE_DIR` and `%APPDATA%\uv\uv.toml` name one cache
  outside AppData, `C:\uv-cache` on the org PC. `windows/update.ps1` prunes
  it once a week, at a moment when no program runs from it.
- **Clean** before each job `runner/clean-work-windows.sh` launches
  `runner/clean-work.ps1` with a process-scoped RemoteSigned policy. The
  script deletes the runner's
  repo checkouts unused for 3 days, and all but the current one under 100 GB
  free. `CLEAN-CI.cmd` runs `windows/clean-ci.ps1`, which empties every work
  folder at once.

## Limits

- **Jobs, not steps** runners speed up only work split into jobs: separate
  jobs, a `matrix`, or runs of several repos.
- **Shared machine** jobs at the same time share ports, the Android emulator
  and the Gradle cache. A test on a fixed port can fail when 2 jobs run it.
- **Disk** each runner keeps its own work folder in `C:\ci\<n>` with
  checkouts and `node_modules`. The job started hook deletes the old ones,
  and `CLEAN-CI.cmd` empties them all.
- **One SSD** the org PC has one SSD of 954 GB. Builds, the workspace
  clones and the sessions' temp files share it, so stale folders have to
  go: no build folder can move to the USB disk without slower builds.
- **Fewer runners** on Windows a lower count removes the runners numbered
  above it: from GitHub, their boot task and their folder. A runner on a job
  goes once the job ends. On a Mac a lower `RUNNER_COUNT` leaves the extra
  runners in place.
- **Recommendation** 1 runner per 4 logical processors and per 4 GB of
  memory, after 8 GB for Windows and the person's apps. It is a rule of
  thumb: a Gradle build can take more.
- **Page needs a person** the count task opens its window on the desktop of
  the logged on person, so Apply needs someone logged on.

## Changes

### 2025-10-29 Several runners on one machine

- **Why** one runner builds one job at a time, and jobs wait in the queue
  while the PC has 16 cores free.
- **Changes**
  - `runner/install.ps1` installs `RUNNER_COUNT` runners, 4 by default, each
    with its folder, name and boot task.
  - `runner/install.sh` does the same on a Mac, 1 by default.
  - The dashboard shows each runner of this PC in its own row.
- **Steps**
  1. This spec.
  2. Both runner scripts.
  3. The dashboard.
  4. Docs and changelog.
- **Docs** `README.md`, `docs/architecture.md`, `docs/user-flows.md`,
  `docs/features.md`, `CHANGELOG.md`.

### 2026-10-29 Faster jobs on the runners

- **Why** each runner downloads its own copy of node, Java and Python through
  the `setup-*` actions.
- **Changes**
  - **Shared tool cache** both scripts point `RUNNER_TOOL_CACHE` and
    `AGENT_TOOLSDIRECTORY` of each runner at `~/actions-runner/_tool`. A tool
    the `setup-*` actions download once then serves every runner.
  - **Mac rerun** `runner/install.sh` rewrites `.env` of each registered
    runner too, and restarts the runner once its job ends.
- **Left out** Defender exclusions for the runner folders and the package
  caches. The next entry adds them.
- **Limits**
  - **Same tool at once** 2 jobs that download the same new tool version at
    the same moment both download it. The `setup-*` actions mark a finished
    copy, so neither job takes a half written one.
- **Steps**
  1. This spec.
  2. Both runner scripts.
  3. Docs and changelog.
- **Docs** `README.md`, `docs/features.md`, `CHANGELOG.md`.

### 2026-10-29 Defender exclusions for the runners

- **Why** Defender scans each file a job writes, and `pnpm install` writes
  tens of thousands of them. The person chose the speed over the scan.
- **Changes** `runner/install.ps1` adds these folders to the Defender
  exclusions:
  - **Runners** `~/actions-runner`, with each `_work` folder and the tool
    cache.
  - **Caches** `~/.gradle`, and `pnpm`, `npm-cache` and `mise` under
    `%LOCALAPPDATA%`.
- **Switch** `RUNNER_DEFENDER_EXCLUSIONS=off` skips the step. Exclusions
  already added stay until `Remove-MpPreference -ExclusionPath` takes them
  out.
- **Limits**
  - **Unscanned code** Defender skips the code jobs check out. The runners
    build only `workbench-soft` repos.
  - **Other antivirus** with Defender switched off, the script prints the
    error and goes on.
- **Steps**
  1. This spec.
  2. `runner/install.ps1`.
  3. Docs and changelog.
- **Docs** `README.md`, `docs/features.md`, `CHANGELOG.md`.

### 2026-10-29 One pnpm store for every job

- **Why** `pnpm/action-setup` sets `PNPM_HOME` under the job's `_temp`, and
  pnpm then keeps its store there. The runner wipes `_temp` after each job,
  so every `pnpm install` downloaded all its packages again. guitar-upscale
  logged `reused 0, downloaded 780` and a 13 minute install.
- **Change** the runner `.env` sets `pnpm_config_store_dir` to the machine's
  usual store: `%LOCALAPPDATA%\pnpm\store` on Windows, `~/Library/pnpm/store`
  on a Mac. pnpm 11 reads this name. It ignores `npm_config_store_dir`.
- **Limits** a runner reads `.env` at start, so a rerun of the script applies
  it once the runner is idle.
- **Steps**
  1. This spec.
  2. `runner/install.ps1` and `runner/install.sh`.
  3. Docs and changelog.
- **Docs** `README.md`, `docs/features.md`, `CHANGELOG.md`.

### 2026-10-29 Long paths

- **Why** `node_modules` and the `.open-next` cache hold paths over 260
  characters, and git clean on the runner failed on them.
- **Change** `runner/install.ps1` sets `git config --global core.longpaths
  true`, and `LongPathsEnabled` in the registry when it runs as admin.
- **Docs** `README.md`, `docs/features.md`, `CHANGELOG.md`.

### 2026-10-30 Runner count from the status page

- **Why** the person wants to set the number of runners on the page, and to
  see how many suit this PC's processors.
- **Changes**
  - **Saved count** `runner/install.ps1` reads `RUNNER_COUNT`, then
    `~/actions-runner/runner-count`, then 4, and saves the count it used.
  - **Removal** the script removes each runner numbered above the count.
    It waits for the runner's job, stops it, deletes its boot task,
    unregisters it with a removal token and deletes its folder.
  - **Count task** the script registers `GitHub Actions runner count (<org>)`.
    The task runs the script with admin rights in the logged on person's
    session, so `gh` has its login and no UAC prompt shows.
  - **Page** the Runners card shows the count, the recommended count with
    the processors and memory behind it, and an Apply button. Apply calls a
    server action that writes `runner-count` and starts the count task.
- **Limits** Windows only. The first run of `runner\install.ps1` after this
  change registers the count task, and Apply says so until then.
- **Steps**
  1. This spec.
  2. `runner/install.ps1`.
  3. The recommendation, the server action and the card.
  4. Docs and changelog.
- **Docs** `README.md`, `docs/architecture.md`, `docs/user-flows.md`,
  `docs/features.md`, `CHANGELOG.md`.

### 2026-10-30 Defender exclusions in one script

- **Why** each Defender exclusion should come from a script in this repo,
  so a new PC gets the same list. A Cargo build under `%LOCALAPPDATA%` was
  scanned, and Defender blocked a langflip test exe there.
- **Changes**
  - **Script** `windows/defender-exclusions.ps1` holds the list and adds it.
    It asks for admin rights when it runs without them, and a rerun is safe.
  - **List** the runner folders, `C:\ci`, `~/.gradle`, the pnpm, npm and mise
    caches, `~/.cargo`, `~/.rustup`, `%LOCALAPPDATA%\media-organizer` for its
    release build, and `DEV_DIR` for local builds.
  - **Runner install** `runner/install.ps1` calls the script.
- **Limits** Windows only. Defender skips the org's own code in these
  folders. Another antivirus switches Defender off, and the script then
  prints the refusal.
- **Docs** `README.md`, `docs/features.md`, `CHANGELOG.md`.

### 2026-10-30 Android SDK outside AppData

- **Why** Expo release builds failed on every runner with
  `Cannot query the value of this provider because it has no value available`
  on `:app:minifyReleaseWithR8`. AGP found no `android.jar` for platform 37.
  Claude Desktop is a packaged app, so a tool run from a Claude session
  writes `%LOCALAPPDATA%` into
  `%LOCALAPPDATA%\Packages\Claude_<id>\LocalCache\Local`. The SDK parts that
  `runner/install.ps1` installed from a Claude session sat there. The
  runners start from a boot task, outside the package, and saw the real
  `%LOCALAPPDATA%\Android\Sdk` without them. A build from a Claude session
  saw the merged view and passed.
- **Changes**
  - **SDK folder** `C:\Android\Sdk`, outside AppData, so a write from a
    Claude session and a read from a runner meet the same files.
    `ANDROID_HOME` overrides it, unless it points under `%LOCALAPPDATA%`.
  - **Copy** `runner/install.ps1` copies `%LOCALAPPDATA%\Android\Sdk` to
    the SDK folder on the first run, with `robocopy`, and skips `.temp`.
    `sdkmanager` then installs into the SDK folder.
  - **Runner env** each `.env` sets `ANDROID_HOME` and `ANDROID_SDK_ROOT`
    to the SDK folder.
  - **Status page** Install looks for adb in `C:\Android\Sdk` as well.
  - **mise** `jdx/mise-action` exports `mise env` into each job, over the
    runner `.env`. When `~/.config/mise/config.toml` sets `ANDROID_HOME`,
    the script points it at the SDK folder with `mise set --file`.
- **Limits** Android Studio keeps its own SDK setting. Point it at
  `C:\Android\Sdk` by hand, or the two copies drift apart.
- **Docs** `README.md`, `docs/features.md`, `CHANGELOG.md`.

### 2026-10-30 Heavy lane and the action cache

- **Why** the PC runs 8 runners. Each Gradle, Cargo or Tauri build takes
  every core, so 8 such builds at once crawled: the keeppad release took 50
  minutes, the servohop one 23, where a build alone takes 10. "Set up job"
  also took 1 to 3 minutes per job, downloading `actions/checkout` and the
  other actions again, with retries when GitHub throttled the download.
- **Changes**
  - **Labels** `Get-Runner` gives the first `RUNNER_HEAVY_COUNT` runners
    (2 by default, at most the count) the extra label `heavy`.
    `Install-Runner` registers with the runner's own labels.
  - **Sync** `Sync-RunnerLabels` lists the org's runners through `gh api`
    and adds or removes `heavy` on GitHub, so an existing registration
    needs no re-run of `config.cmd`. Without `gh` access it says so and
    goes on.
  - **Action cache** `.env` gets `ACTIONS_RUNNER_ACTION_ARCHIVE_CACHE`,
    the shared folder `~/actions-runner/_actions-cache`. The runner reads
    `.env` at start, so the setting reaches the worker. The runner only
    reads the folder, `<owner>_<repo>/<sha>.zip`, and skips it when it is
    missing. `runner/cache-actions.ps1` fills it: it collects the `uses:`
    lines of the workflows under `DEV_DIR` and the actions the runner logs
    name, resolves each tag to its commit with `gh api`, and downloads the
    zip from `api.github.com/repos/<repo>/zipball/<sha>`, which GitHub did
    not throttle (650 KB/s against 10 KB/s from codeload.github.com).
    `install.ps1` runs it before it starts the runners.
  - **Workflows** each repo's Gradle, Cargo and Tauri jobs switch to
    `runs-on: [self-hosted, heavy]`. Lint, test and bundle jobs stay on
    `local`.
- **Limits** a heavy runner also takes light jobs, since it keeps `local`.
  The Mac runner has no heavy label, so a heavy job waits for the PC.
- **Docs** `README.md`, `docs/architecture.md`, `docs/features.md`,
  `CHANGELOG.md`.

### 2026-11-01 Runners keep GitHub while the PC sits at 100% CPU

- **Why** on 2026-11-01 GitHub showed all 8 runners offline while their
  `Runner.Listener` processes kept running. The `_diag` logs show token
  requests taking 20 to 60 s, broker long polls timing out after 100 s and
  jobs failing with 0 steps. The network was fine, and the PC sat at 100% CPU
  with 2 GB of 31 GB free. The boot task had no priority set, so Task
  Scheduler gave it 7: below normal CPU, I/O and memory priority, inherited by
  the listener and the worker. Any desktop app beat them to the CPU.
- **Changes**
  - **Boot task** `Start-Runner` passes priority 4 to `Register-BootTask`,
    as the status page task already does: normal for the CPU, I/O and memory. `start.cmd` and `run.cmd` then
    start at normal, and the listener's pages stop going first under memory
    pressure.
  - **Process priority** a child process gets normal priority from an above
    normal parent, so a task priority alone can't lift the listener.
    `Set-RunnerPriority` writes `CpuPriorityClass` 6 (above normal) under
    `Image File Execution Options\Runner.Listener.exe\PerfOptions` and the
    same for `Runner.Worker.exe` in HKLM. Windows applies it to each start
    of those programs, the worker the listener spawns per job included.
  - **Rerun** `Register-ScheduledTask -Force` rewrites the task of an
    existing runner, and `Start-Runner` restarts its listener once idle, so
    a rerun of the script moves existing runners over.
- **Limits** build steps the worker starts get normal priority, where they
  had below normal through the task before. Builds now compete with the
  desktop on equal terms. The heavy label still caps big builds at 2. The
  setting is per program name, so it reaches any `Runner.Listener.exe` on
  the PC.
- **Docs** `README.md`, `CHANGELOG.md`, `TODO.md`.

### 2026-11-01 A watchdog restarts a runner that stays offline

- **Why** on 2026-11-01 all 8 runners showed offline for 12 hours while
  their tasks showed Running. The listeners from 12:53 wrote their first log
  line 34 minutes after they started, at priority 7 on a PC at 100% CPU.
  `START.cmd` skips a task that runs, so only an admin restart helped. The
  priority fix of the entry above sat unused: the update task's
  `git merge --ff-only` stopped on a `TODO.md` that another session had
  edited in the checkout.
- **Changes**
  - **Watchdog** `windows/runner-watchdog.ps1` asks GitHub for the runners
    of the org. A runner task that runs, started over 10 minutes ago and
    whose runner GitHub shows offline counts as hung. The script stops the
    task, ends its `Runner.Listener` and starts the task again.
  - **Update task** `windows/update.ps1` runs the watchdog on each turn,
    every 5 minutes, ahead of the install lock, since a stuck install held it
    for over an hour on 2026-11-01. The task runs as admin,
    so it can end the listener.
  - **START.cmd** `windows/start.ps1` restarts a hung runner too. When it
    runs without admin rights, it asks for them, as it does for a task
    Windows refused to start.
  - **Local edits** the update merge passes `--autostash`, so an edited
    tracked file no longer blocks a release. When the edit clashes with the
    release, git keeps it in the stash, and `update.log` says so.
- **Limits** the watchdog needs the `gh` login with `admin:org`. Without an
  answer from GitHub it leaves every runner alone. The update task runs only
  while the person is logged in. A restart can't help while the PC starves
  the listener, so the priority fix above still matters.
- **Docs** `README.md`, `docs/features.md`, `docs/architecture.md`,
  `CHANGELOG.md`, `TODO.md`.

### 2026-11-05 Each runner cleans its own work folder

- **Why** on 2026-11-05 `C:\ci` held 64.7 GB in `C:\ci\1` alone, and C:
  had 33 GB free of 932 GB. Each of the 8 runners keeps a checkout and its
  `node_modules` of every repo it ever built, and a repo that stopped
  getting jobs stays there. Emptying `C:\ci` by hand meant stopping all 8
  runners, since only the runner itself knows when it is idle.
- **Changes**
  - **Hook** `runner/clean-work.ps1` runs as the runner's job started hook,
    through `ACTIONS_RUNNER_HOOK_JOB_STARTED` in `.env`. The runner runs it
    before the first step, so its own folder is free to clean, and the
    other 7 runners stay untouched.
  - **Folder** the hook takes the runner's work folder from the parent of
    `RUNNER_WORKSPACE`, such as `C:\ci\3`, and the current repo from its
    leaf. `_actions`, `_temp`, `_tool` and `_PipelineMapping` stay.
  - **Last use** the hook sets the current repo folder's last write time to
    now, since a checkout leaves the top folder's time as it was.
  - **Old repos** a repo folder unused for `RUNNER_CLEAN_DAYS` days, 3 by
    default, goes.
  - **Low disk** with less than `RUNNER_CLEAN_MIN_FREE_GB` free on the
    work drive, 60 by default, every repo folder but the current one goes.
  - **Fast start** the hook renames each folder to `_trash-<time>` on the
    same drive, which is instant, and a detached `robocopy /MIR` from an
    empty folder deletes it after. `robocopy` handles paths over 260
    characters. The next hook run also deletes a `_trash-*` folder a
    reboot left behind. The hook clears `RUNNER_TRACKING_ID` first, since
    the runner ends the processes a job leaves with that id.
  - **Keep in step** `AGENTS.md` lists the changes that MUST update both
    clean scripts, and `dashboard/status/clean-sync.test.ts` checks that
    they read the work root, the org and the task names as
    `runner/install.ps1` sets them.
  - **Safe fail** the hook catches each error, prints it to the job log and
    exits 0, so a locked file can't fail a build.
  - **Install** `runner/install.ps1` copies the hook to
    `~/actions-runner/hooks/clean-work.ps1`, so a move of this repo keeps
    the path valid, and writes the hook and both settings into each `.env`.
    A rerun applies them once each runner is idle, as for the other `.env`
    settings.
  - **By hand** `CLEAN-CI.cmd` in the repo root runs
    `windows/clean-ci.ps1` as admin. It waits up to 10 minutes for a gap
    between jobs, stops the runners, moves each work folder to
    `C:\ci-trash-<time>`, starts the runners on empty folders, then deletes
    the trash at idle priority, 4 folders at a time. Only an admin can stop
    the listeners, so the script asks for the rights.
    A folder that a process holds stays where it is, and the runners start
    again even when a move fails.
- **Limits**
  - **Cold builds** the first job of a repo after a clean checks it out and
    installs its packages again. The shared pnpm store and Gradle cache keep
    the download small.
  - **Copies per runner** 8 runners still keep up to 8 copies of an active
    repo. The low disk rule caps them when space runs short.
  - **Idle runner** a runner that gets no job cleans nothing. The low disk
    rule then waits for its next job.
  - **Windows only** the Mac runner keeps one runner and its `_work`
    folder as before.
  - **Other folders** the Claude worktrees, the leftover git worktrees
    beside the repos, `%TEMP%` and the package caches stay out of this
    change.
- **Steps**
  1. This spec.
  2. `runner/clean-work.ps1` with a test that runs it on a temp work
     folder.
  3. `runner/install.ps1`: the copy and the `.env` lines.
  4. `CLEAN-CI.cmd` and `windows/clean-ci.ps1`.
  5. Docs and changelog, and the top sections of this spec.
- **Docs** `README.md`, `docs/features.md`, `docs/architecture.md`,
  `CHANGELOG.md`.

### 2026-11-10 One trash delete per runner

- **Why** each job start launched one more `rd /s /q` over every `_trash-*`
  folder of its runner, at idle priority, while the last one still ran. On
  2026-11-10 about 530 of them ran, starved by the builds, and the trash
  stayed: `C:\ci\1\_trash-20261109191120-suno-download` kept 11,389 entries
  for a minute. The disk then stayed under 60 GB, so every job start moved
  all the other checkouts of its runner to the trash. Each delete of a
  hardlink into the shared pnpm store also failed reads of the same file in
  running jobs with `EBUSY`, which ci's setup action now avoids by copying.
- **Change** the hook starts the delete as a second run of itself, with
  `-DeleteTrash`. That run holds the mutex `Global\WorkbenchSoftTrash-<n>`
  for its runner, so a second one exits at once. It runs at below normal
  priority, so it ends between builds.
- **Steps**
  1. This spec.
  2. `runner/clean-work.ps1`, and its copy in `~/actions-runner/hooks`.
  3. Docs and changelog.
  - `runner/gh` goes first on the jobs PATH and retries a `gh` call that
    never reached GitHub. Two skyaltar releases stopped on a TLS handshake
    timeout while the PC downloaded tools.
  - `runner/install.ps1` copies mise into `_mise\bin`. Jobs that started on
    an empty one each downloaded it, and all but one failed on the rename.
  - `runner/clean-work.ps1` removes an npm tool in `_mise` that has no
    `node_modules`, older than 15 minutes. The full disk of 2026-11-10 left
    oxfmt that way, and mise counted it installed.
- **Docs** `README.md`, `CHANGELOG.md`.

### 2026-11-10 The runners copy from their own pnpm store

- **Why** the setup action of `workbench-soft/ci` moved to `C:\ci\_pnpm-store`
  with copied packages, but jobs that run `pnpm install` themselves, such as
  the memories Release build, still read the user store. Its files keep
  hardlinks in old checkouts and dev clones, and memories Release run
  42686695645 failed with `ERR_PNPM_EBUSY ... copyfile` from it while one of
  those links got deleted.
- **Change** `runner/install.ps1` writes `pnpm_config_store_dir` as
  `<work root>\_pnpm-store` and `pnpm_config_package_import_method=copy`
  into each `.env`. No checkout then links a store file, so a delete can't
  lock a file a job reads. `pnpm_config_confirm_modules_purge=false` lets
  pnpm replace a `node_modules` made from the old store without a prompt.
- **Limits** a runner reads `.env` at start: the count task reruns the script
  and restarts each runner once it is idle.
- **Docs** `README.md`, `docs/features.md`, `CHANGELOG.md`.

### 2026-11-10 Jobs keep their own mise tools

- **Why** 135 runs failed across the org from 7 to 10 November. The jobs ran
  the PC's own mise: each installed its 25 global tools, MCP servers and agent
  CLIs included, and failed when a session held or swapped one, such as
  `github-mcp-server\2.0.3 is being used by another process` in servohop and
  `sccache\0.19` in app-updater.
- **Changes**
  - `runner/mise-ci.toml` lists the tools a job may call without a repo pin.
  - `runner/install.ps1` copies it to `<work root>\_mise\config.toml`, sets
    `MISE_DATA_DIR` and `MISE_GLOBAL_CONFIG_FILE` in each runner's `.env`,
    installs the tools once and puts `_mise\shims` on the jobs' PATH.
  - `windows/clean-ci.ps1` keeps `_mise`.
  - `runner/clean-work.ps1` writes one plain line for a folder a process
    holds, in place of a red `Rename-Item` error that read like the cause of
    each failed job.
- **Docs** `README.md`, `CHANGELOG.md`.

### 2026-11-13 The action cache reads only the newest runner logs

- **Why** `runner/cache-actions.ps1` read all 1474 `Worker_*.log` files
  (419 MB) on each install, which held an install at "Filling the action
  cache" for over an hour on 2026-11-01 at 100% CPU.
- **Change** it reads the 50 newest logs of each runner's `_diag`, 400 at 8
  runners. The workflows under the workspace root still name each action a
  repo uses today, so the older logs add little.

### 2026-11-13 Why `_pnpm-store` has no clean rule

- **Why** `C:\ci\_pnpm-store` only grows, and `runner/clean-work.ps1` has no
  rule for it.
- **Decision** it stays. Every job of every runner reads it at once, so a
  prune before one job could pull a package from under another. Its copied
  packages make one more install cheap, and a full disk shows on the page.
  `CLEAN-CI.cmd` with an empty queue is the place to drop it, once a prune
  there is needed.

### 2026-11-17 A restart catches the gap between jobs, on 6 runners

- **Why** `Stop-RunnerWhenIdle` in `runner/install.ps1` polled every 10 s.
  With a busy queue the listener takes its next job within seconds, so the
  poll missed each gap and runners 2 to 4 waited over an hour on 29 Oct.
  8 jobs plus local builds and the emulator on 31 GB RAM also grew
  `pagefile.sys` to 82 GB and filled the disk.
- **Change** the poll runs every second, and the stop follows at once.
  The owner picked 6 runners, written to `runner-count`.
- **Test** the update task reruns `runner\install.ps1` once the tag with this
  change lands, which restarts each runner and removes runners 7 and 8.

### 2026-11-17 3 heavy runners, and no empty tool folders

- **Why** the owner wants to try 3 heavy runners in place of 2. The count
  came only from `RUNNER_HEAVY_COUNT`, which the update task doesn't set, so
  each install went back to 2. A half install also left empty `uv\0.13.6` and
  `python\3.13.18` folders in `C:\ci\_mise\installs`; mise counted them
  installed, and songfactory and the scraper failed.
- **Change** `runner/install.ps1` reads `runner-heavy-count` beside
  `runner-count` when the variable is unset, still capped at the runner
  count. `Install-CiMise` removes each empty version folder before
  `mise install`, which then fills it again.
- **Limits** back to 2 when the PC runs out of memory with 3 heavy builds.

### 2026-11-24 The trash delete outlives its job

- **Why** on 2026-11-24 C: fell from 34 GB to 2 GB free in 2 hours, and a
  guitar-upscale build failed with `ENOSPC`. 31 `_trash-*` folders sat in
  `C:\ci\1` to `C:\ci\6`. The oldest, from 15:16, still held 103,867
  entries, cut off in the middle of its `.pnpm` folder at `firebase`. No
  `-DeleteTrash` run was alive while all 6 runners had jobs, so each delete
  ended before its trash did, most likely with the job that started it.
  The loop also stopped once the trash count didn't drop, which a new
  folder from the same job's setup action can cause.
- **Change** the hook starts the delete through `Win32_Process.Create`, so
  the WMI service owns it and it leaves the job's process tree. The loop
  stops only after a pass that removes no folder it listed, and runs at
  normal priority while the drive is under `RUNNER_CLEAN_MIN_FREE_GB`.
  Each run logs every folder to `clean-work-trash.log` beside the runner's
  folders in `C:\ci\<n>`, since the runner empties `_temp` each job.
- **Found on the way** a `PriorityClass` in the `Win32_ProcessStartup`
  settings left the new process doing nothing, so the hook sets the
  priority after the start.
- **Steps**
  1. This spec.
  2. `runner/clean-work.ps1`, its test, and its copy in
     `~/actions-runner/hooks`.
  3. Docs and changelog.

### 2026-11-30 Build folders stay on the SSD, stale folders go

- **Why** C: of the org PC hit 0 GB free on 2026-11-16, 2026-11-23 and
  2026-11-30, and builds died on "not enough space on the disk", such as
  memories run 46211064707. Under 60 GB free the clean hook deletes every
  other checkout, so each job began from a fresh clone.
- **Measured on C:** `%LOCALAPPDATA%\uv` 86.5 GB, `C:\ci` 58 GB,
  `~/actions-runner/_tool` 32.6 GB, the old `_work` folders 28 GB,
  `~/.gradle` 25.6 GB, `~/.android` 14 GB.
- **First plan, dropped** move the work root, the Gradle home and the uv
  cache to D:, which had 1,485 GB free. `Get-PhysicalDisk` shows D: as a
  WD My Passport, a hard disk on USB, and C: as the PC's only SSD. With 3
  robocopy moves running, D: sat at 1,639 % disk time, and `mise install`
  into `D:\ci\_mise` took 15 minutes for 7 tools. CI there would run far
  slower, against the goal of faster builds.
- **Picked** the hot folders stay on C:. The space comes from deleting
  what is stale, and from a cache that stops growing.

  | Folder                              | Size  | What happens                       |
  | ----------------------------------- | ----- | ---------------------------------- |
  | Old uv cache in `%LOCALAPPDATA%`    | 71 GB | replaced by `C:\uv-cache`, deleted |
  | Old `_work` of each runner          | 28 GB | deleted, the runners use `C:\ci`   |
  | Old Gradle caches, half moved       | 20 GB | deleted, Gradle fills new ones     |
  | `D:\ci`, `D:\gradle`, `D:\uv-cache` | small | deleted, left by the first plan    |

- **uv cache** it held a month of environments of uvx MCP servers, one per
  server version. The new cache is `C:\uv-cache`, outside AppData, so the
  Claude app can't redirect it into its own package folder. The variable
  `UV_CACHE_DIR` names it, and `%APPDATA%\uv\uv.toml` holds the same
  `cache-dir`: the MCP gateway starts its servers without the user
  variables, and 20 `mcp-reddit` servers ran from the old cache an hour
  after the variable was set.
- **Weekly prune** `windows/update.ps1` runs `uv cache prune` at most once
  a week. A prune waits while a uv program holds the cache, so the task
  starts it only when no program runs from the cache, in practice right
  after a boot.
- **Gradle** `GRADLE_USER_HOME` was set to `D:\gradle` from 10:47 to 12:02
  on 2026-11-30, and builds in that time used the USB disk. It is unset
  again, and each runner restarted without it. A robocopy had moved part
  of `~/.gradle/caches` away by then, so the rest got the name
  `caches-half-moved` and Gradle fills a new `caches` on the SSD.
- **Defender** `windows/defender-exclusions.ps1` adds the folders in
  `GRADLE_USER_HOME` and `UV_CACHE_DIR` when they are set.
- **Old folders** `scripts/person-steps/free-c-drive.ps1` deletes the
  stale folders above. Each step checks first that no runner and no
  running program uses its folder, and skips a junction or a folder under
  one. `-DryRun` prints the plan and deletes no file. Auto mode denies a
  folder delete to an agent, so the person runs it.
- **Not touched** `C:\Programming`, Docker, `%LOCALAPPDATA%\Packages` and
  `%TEMP%\claude`. Another session moves the cold ones to D:.
- **Trash script** `scripts/person-steps/delete-ci-trash.ps1` reads
  `RUNNER_WORK_ROOT` as the install does.
- **Steps**
  1. This spec.
  2. `windows/update.ps1`, `windows/defender-exclusions.ps1`, the trash
     script and the sync test.
  3. `scripts/person-steps/free-c-drive.ps1` and `TODO.md`.
  4. Docs and changelog.

### 2026-11-30 Kept app folders in the tool caches get a clean rule

- **Why** apps keep node_modules, native builds and cargo targets between
  jobs, one folder per runner: tickalot, memoire and spotthecam in
  `~/actions-runner/_tool`, memories, shuttrix and servohop in
  `C:\ci\<n>\_tool`. They held 44 GB and about 50 GB on 2026-11-30, the
  shared one up from 32.6 GB that morning, and no rule removed one.
- **Rule** the job start hook removes a kept folder unused for
  `RUNNER_TOOL_CLEAN_DAYS` days, 7 by default, or for 1 day on a drive under
  `RUNNER_CLEAN_MIN_FREE_GB`. In the shared cache a kept folder is a child of
  a top folder, such as `tickalot-modules\NIFELHEIM-2`. In the runner's own
  `_tool` it is the top folder, such as `shuttrix-android-apk`.
- **Last use** the newest time of the folder and its children. A keep
  script moves its folders out at the start of a job and back at the end,
  so each use changes a child.
- **Stays** a `setup-*` tool, found by a `*\*.complete` marker under its top
  folder, such as `node\24.22.1\x64.complete`, and `bundletool`, a file.
- **Delete** a move to `_trash-*` in the runner's work folder, which the
  trash delete empties. A folder on another drive or held by a process
  stays until a later job.
- **Cost** a removed folder makes the next job of that app on that runner
  build it from zero, a few minutes once a week at most.
- **Steps**
  1. This spec.
  2. `runner/clean-work.ps1` and its test.
  3. README and changelog.

### 2026-11-30 A busy runner no longer holds the update

- **Why** on 2026-11-30 the update task started `runner\install.ps1` at
  17:58 for v2026.11.30.2. It sat at "NIFELHEIM is running a job, waiting
  for it to finish", then the same for NIFELHEIM-2, past 18:35.
  `Stop-RunnerWhenIdle` waits for each busy runner in turn, and the install
  holds the install lock all that time. v2026.11.30.3 and .4, the new status
  page, couldn't install. The action cache step before it also had no cap:
  `Invoke-WebRequest -TimeoutSec` in Windows PowerShell 5.1 covers the
  connect and the headers, and a body that stalls can wait forever.
- **Change**
  - `runner/restart-when-idle.ps1` holds the wait, the stop and the boot
    task of one runner. For a busy runner `runner\install.ps1` starts it
    through `Win32_Process.Create` and goes on, so the WMI service owns the
    wait and the Task Scheduler run of the update ends. It restarts the
    runner once its job ends, with the files the install just wrote.
  - `runner\install.ps1` runs `runner\cache-actions.ps1` as a child process
    and ends its tree after 15 minutes, `RUNNER_CACHE_MINUTES`. Each zip
    download gets 120 s in place of 600 s.
  - A removal of a runner above the count still waits in place, since its
    folder goes right after.
- **Test** the next update installs the newest tag within 5 minutes of a
  busy runner, and the busy runner restarts after its job.

### 2026-11-30 The low disk limit moves from 60 GB to 100 GB

- **Why** C: of the org PC fell from 130.6 GB to 61.4 GB free in an hour on
  2026-11-30, and the hook acted only under 60 GB. The person picked 100 GB.
- **Change** `RUNNER_CLEAN_MIN_FREE_GB` defaults to 100. Under it each job
  start keeps only its current checkout and drops kept app folders unused
  for a day.
- **Cost** while C: stays under 100 GB, each runner clones its other repos
  anew and rebuilds their kept folders. A Docker disk compact through
  `free-disk.ps1` of workspace gives back about 45 GB for that.
- **Steps**
  1. This spec.
  2. `runner/clean-work.ps1`, README and features docs, changelog.

### 2026-12-10 A rust install no longer deadlocks on its own rustup shim

- **Why** app-updater Release run 48470866685 hung 3 hours in
  `jdx/mise-action` on FENRIR, and Checks run 48470866451 hit its 40 minute
  limit twice on FENRIR-2. `rust = "latest"` moved to 1.100.1, so each job
  ran `mise install rust@1.100.1`. Without `CARGO_HOME` or `RUSTUP_HOME`
  mise looks on PATH for a rustup when it can't follow the proxies in
  `~/.cargo/bin`, and took `C:\ci\_mise\shims\rustup.exe`. That shim ran
  mise again, which waited for the rust install lock its own grandparent
  held. The lock sits in `%TEMP%\mise\lockfiles` and is keyed on the shared
  `~/.rustup`, so one hung job blocked every rust install on the PC.
- **Why FENRIR** its `_mise\shims` kept rust shims from 2026-12-07. A plain
  `mise reshim` drops them, but the admin run of `runner/install.ps1`
  stopped at its first `mise` call: WinGet installs mise as a symlink in
  `WinGet\Links`, and build 26300 refuses an elevated process that follows a
  link the user made ("The symbolic link cannot be followed because its type
  is disabled").
- **Changes**
  - `runner/install.ps1` loads `runner/job-environment.ps1` to write
    `CARGO_HOME` and `RUSTUP_HOME` into each runner's `.env`, so mise runs
    `~/.cargo/bin/rustup.exe` itself.
  - `runner/mise-ci.toml` leaves `rustup` and `rustup-init` out of the
    shims.
  - `runner/install.ps1` calls the file the mise link points to, so the admin
    run reaches `mise install` and `mise reshim` again.
- **Limits** a runner reads `.env` at start: the count task reruns the
  script and restarts each runner once it is idle.
- **Steps**
  1. This spec.
  2. `runner/install.ps1`, `runner/mise-ci.toml`, changelog.

## Member bootstrap storage

The dedicated member installer also uses `~/actions-runner/member-runner`
and `<system drive>\ci\member` on Windows. Its job-start hook is the same
`runner/clean-work.ps1`, scoped by `RUNNER_WORKSPACE` to that runner's work
directory. The legacy count installer never owns this registration.

`CLEAN-CI.cmd` stops and restarts the exact member scheduled task alongside
legacy runner tasks. When it empties a work directory, it preserves that
directory's owner and ACL so the member task can still write with limited
rights. If recreation or permission restoration fails, the original folder
is restored; a failed rollback stops trash deletion. The per-job hook keeps
using the member's own `C:\ci\member` workspace.

`~/actions-runner/setup/<commit>` retains the exact installer source because
service recovery may need it. Mac `~/actions-runner/toolchain` and Windows
`<system drive>\ci\_mise` hold installed tools and caches, including Windows
Python3 shims. Mac `~/Library/Android/sdk` and Windows
`<system drive>\Android\Sdk` retain versioned Android SDK components. These
are installation dependencies, so per-job cleanup does not delete them.
The member runner's `_tool` and `_pnpm-store` are shared across its jobs;
uninstall can remove them after the runner is stopped. Mac checkout caches
remain local to this runner and are removed when it is decommissioned.

## Job-start cleanup design

The Windows [job-start hook](../runner/clean-work.ps1) stays self-contained:
the legacy installer copies it into `~/actions-runner/hooks`, while the member
installer copies it into `~/actions-runner/member-runner`. Neither copied hook
depends on additional source modules. This section keeps the detailed rationale
outside the 100-line executable file.

The hook only cleans the current runner's work directory. It explicitly marks
the active checkout's last-use time because Git checkout does not reliably
refresh the parent directory timestamp. It renames old checkouts on the same
drive before deleting them, so job startup does not wait for recursive deletion.
Locked directories remain in place for another attempt.

Project caches in `_tool` and the shared tool cache are aged using the newest
directory or child timestamp: keep scripts move these directories between jobs.
Completed setup-action installations, identified by their `.complete` marker,
remain available. Cache retention shortens when the drive is low on space.

One named mutex serializes detached trash deletion per runner. The log is a file
beside the work directories, so directory cleanup does not move it. The deleter
rescans for newly renamed trash, but exits when no directory could be removed;
locked files are retried by a later job. WMI launches it outside the job's process
tree so job completion cannot kill it halfway through. Priority is assigned after
creation: below normal on a healthy disk, normal when space is low.

Android launch checks leave temporary `.qcow2` overlays. The hook removes those
older than a day and ignores files still held open. An interrupted mise npm
installation can retain a directory without `node_modules`; after 15 minutes,
the hook removes that incomplete directory so mise can install it again.
Cleanup errors are reported without failing the build. Shared settings remain
covered by `dashboard/status/clean-sync.test.ts` as required by `AGENTS.md`.

### 2026-12-07 Exercise the Oracle cleanup hook on Linux CI

- **Why** Windows dashboard tests skip the Linux cleanup hook, and the
  native bootstrap matrix runs only on Windows and macOS. A Linux hook
  regression can therefore pass Checks and fill a runner's disk.
- **Acceptance** run the existing cleanup tests on an isolated Ubuntu runner
  in Checks with the pinned Node version. Preserve the existing Windows and
  macOS checks, main trigger and optional PR policy. Test the hook against
  temporary directories only; no enrolled runner or secrets are required.
- **Docs** record the coverage in the changelog.

### 2026-12-07 Reuse the source guard's mise setup in Windows scripts CI

- **Why** Checks run 47756064349 set up mise twice in the scripts job:
  the standalone action took about 15 seconds before the source guard
  set up mise and Node again. The guard already installs mise on Windows.
- **Acceptance** the scripts job calls the pinned source guard first, then
  installs the remaining tools with the trusted mise configuration. Keep
  the source-line, Markdown, shell and PowerShell checks mandatory. A
  regression test asserts the setup and check order; measure the next
  equivalent hosted Windows scripts job before claiming a speedup.
- **Docs** changelog. No runner installer or application behavior changes.

### 2026-12-07 Recheck the latest Checks attempt before release writes

- **Why** a successful Checks callback can arrive after a newer retry starts
  or fails. The callback previously skipped the live check, and manual
  releases checked only once before selecting the tag.
- **Acceptance** both callback and manual releases query the latest Checks
  run for the target main revision at entry and immediately before tag or
  release writes. Pending, failed, missing or unreadable results stop writes.
  Load the shared controller from the workflow revision, not an older source
  checkout. Create the release with its tag and exact source SHA, with no
  separate tag push. Preserve serialization, event guards and all checks.
- **Tests** exercise the gate with isolated success, pending, failed, missing
  and API-error responses on Linux, and assert both workflow call sites.
- **Docs** README and changelog. No installer or dashboard behavior changes.

### 2026-12-07 Move Pinater provisioning to its private repo

- **Why** `pinater-enroll.yml` targeted the self-hosted labels from this public
  repo. The org runner group serves private repos only, so run 47793046647
  stayed queued for 2.5 h. That control stays.
- **Change** the workflow and `enroll-windows.ps1`, `enroll-unix.sh` move to
  `workbench-soft/chatgpt-auto-continue`, which already holds the same
  `registry-policy.ps1`. `runner/pinater/` and its policy smoke go from here.
- **Bootstrap** `runner/install.ps1`, `runner/setup/windows-main.ps1` and
  `runner/setup/macos.sh` drop the Pinater step. It ran with no enrollment
  token, and Chrome rejects that registry entry for an off-store CRX on a PC
  outside a domain. `SETUP-PINATEL.cmd` and the private workflow cover each PC.
- **Docs** README and changelog.

### 2026-12-08 Windows startup hook execution policy

- **Why** GitHub starts PowerShell hooks without an execution-policy option.
  A Windows runner with the default Restricted policy failed before checkout.
- **Change** both Windows installers copy the cleanup script and a Bash
  entry point together, and register that entry point as the job-start hook.
  It invokes Windows PowerShell with RemoteSigned for that process only;
  machine and user policies are not rewritten, and Group Policy still applies.
- **Recovery** the existing updater installs the next release on the owner
  PC and restarts idle runners. Members receive the fix on setup or refresh.
- **Verification** the Windows regression exercises the wrapper with a local
  temporary script, a path containing spaces, and a nonzero child exit code.

### 2026-12-09 Heavy jobs run below normal CPU priority

- **Why** main Checks run 48207801937 of `chatgpt-auto-continue` failed its
  Playwright suites while Android builds of other repos (`clang++`, `java`,
  `hermesc`) held the 16-thread PC at 100% CPU. The suites ran 3 to 5 times
  slower (flows 135 s against about 40 s) and passed minutes later on a quiet
  PC. Every job step ran at normal priority: the worker starts above normal
  through its `PerfOptions` key, and Windows starts the child of an above
  normal process at normal. A heavy build and a browser test shared the CPU
  as equals.
- **Change**
  - **Heavy runners** `runner/install.ps1` writes `RUNNER_HEAVY=1` into the
    `.env` of each runner with the `heavy` label.
  - **Per job** `runner/job-priority.ps1`, which the job-start hook runs on a heavy runner,
    asks the GitHub API for the labels of the job on this runner. When they
    hold `heavy`, it sets the job's `Runner.Worker` to below normal. Windows
    gives a below normal process's children its class, so each step, Gradle
    daemon and compiler of that job starts below normal. Light jobs keep
    normal priority on every runner, heavy ones included.
  - **Listener** `Runner.Listener` keeps above normal and renews the job with
    GitHub, so a starved heavy job stays assigned.
- **Rejected**
  - **All jobs of a heavy runner** a per-path `PerfOptions` key would lower
    the light jobs that land on the 3 heavy runners too, half of them.
  - **Longer test timeouts** they hide the contention and slow every run.
- **Limits** the label check costs one `gh api` call per job on a heavy
  runner. When it fails, the job keeps normal priority and the hook says so.
  A heavy build on an idle PC still takes every core: below normal only
  yields to normal work.
- **Docs** `README.md`, `docs/architecture.md`, `docs/features.md`,
  `CHANGELOG.md`.

### 2026-12-09 Defender skips the Android SDK and the emulators too

- **Why** the person wants Defender to skip every folder the org's repos
  and runners use, on each PC. The Defender log of NIFELHEIM showed
  `C:\Android\Sdk`, the SDK the runners build with since 2026-10-30, and
  `~/.android`, where the emulators keep their disks, outside the list.
  `%LOCALAPPDATA%\Android\Sdk` was added by hand on 2026-10-29, so a new PC
  missed it.
- **Change** `windows/defender-exclusions.ps1` adds:
  - **Android SDK** the SDK folder that `runner/install.ps1` picks, and
    `%LOCALAPPDATA%\Android\Sdk`, which Android Studio and the first copy use.
  - **Emulators** `~/.android`.
  - **uv** `%LOCALAPPDATA%\uv`, the uv cache when `UV_CACHE_DIR` is unset.
  - **Named folders** the folders in `ANDROID_HOME`, `ANDROID_SDK_ROOT`,
    `CARGO_HOME`, `RUSTUP_HOME`, `CARGO_TARGET_DIR` and `MISE_DATA_DIR`,
    when a PC sets them.
- **Rollout** the update task of a runner PC reruns `runner/install.ps1`
  once this script changes, and the install calls it. A PC without runners
  gets it from the Windows setup of `workspace` or a run of the script.
- **Rejected** process exclusions such as `node.exe` and `java.exe`. They
  skip each file those programs open anywhere on the PC, downloads included.
  NIFELHEIM has three from 2026-10-29, added by hand, and the script leaves
  them as they are.
- **Test** `dashboard/status/clean-sync.test.ts` checks that the script
  picks the SDK folder as `runner/install.ps1` does.
- **Docs** `README.md`, `docs/features.md`, `CHANGELOG.md`.

### 2026-12-10 A runner PC stays awake on mains power

- **Why** NIFELHEIM went into Modern Standby at 04:21 Sydney on 2026-12-10
  and stayed there until the person pressed the power button at 09:14.
  Event 41 shows `ConnectedStandbyInProgress=true`. Windows 11 Balanced
  sleeps after 30 minutes on AC, and this PC's standby is "Network
  Disconnected", so every runner went offline. The nightly Play bundles of
  NeuroHop and SongCatcher waited 4.5 hours for a runner, and Workbench
  Games got none.
- **Change** `runner/stay-awake.ps1` sets `standby-timeout-ac` and
  `hibernate-timeout-ac` to 0 on the active power scheme, and
  `runner/install.ps1` runs it after the Defender step. The screen still
  turns off, and the battery settings stay. `RUNNER_STAY_AWAKE=off` skips it.
- **Rollout** the update task reruns `runner/install.ps1` on each runner PC
  once a file under `runner/` changes, so FENRIR gets it too.
- **Docs** `README.md`, `CHANGELOG.md`.

### 2026-12-11 Validate the Windows runner formatter before startup

Both Windows Full provisioning paths install mise-managed oxfmt 0.75.0 and
format and check a disposable file. A fresh PC retries once with a forced
reinstall when the formatter's runtime dependency tree is incomplete. This
catches the missing tinypool failure seen in Lumiere Desktop CI. If a runner
is already registered or running, setup does not force-replace its shared
installation. A failing probe stops setup instead of starting an unready
runner. Repo-specific mise pins still govern individual jobs.

### 2026-12-17 pnpm links with junctions in every Windows job

- **Why** `pnpm install` failed on FENRIR with "UNKNOWN: unknown error, open"
  in servohop, memories, tripforge and neuroigry. An elevated runner makes true
  symlinks, and Windows build 26300 refuses to follow them. `actions/setup` of
  `ci` fixes its own install only, so a step that calls pnpm itself still broke.
- **Change** `runner/job-environment.ps1` loads `runner/pnpm-junctions.cjs`
  through `NODE_OPTIONS` for each job. The file is the copy of
  `actions/setup/pnpm-junctions.cjs` in `ci`.
- **Old links** pnpm keeps a link that already points to the right place.
  `runner/clean-work-windows.sh` moves each old `node_modules` to the trash,
  once per runner, and leaves `.junctions-1` in its work folder.
- **mise** `_mise\bin` with the jobs' `mise.exe` comes first on the jobs' PATH. A shim
  found the WinGet link, and songfactory Release 49964306437 could not unpack
  its cache with the `zstd` shim.
- **Limits** a step that sets its own `NODE_OPTIONS` replaces the preload.
- **Rollout** the update task reruns `runner/install.ps1`, so FENRIR gets it too.

### 2026-12-17 Execution policy on each runner

- **Why** FENRIR-3 failed a plain `run:` step of memories Checks with "running
  scripts is disabled": GitHub dot-sources each PowerShell step from a temp
  `.ps1` file, and Windows client editions ship with the Restricted policy.
  NIFELHEIM runs RemoteSigned and passes.
- **Change** `runner/execution-policy.ps1` prints the machine policy of Windows
  PowerShell in the install log and sets it to RemoteSigned when it is
  Restricted, AllSigned or unset. A group policy still wins and leaves a warning.
- **Verified** EP01: after #323, the default-shell `git clean` step that failed
  passes on FENRIR-4 in memories Checks 49991864175 (job 154097197118) and
  Shuttrix release 49991843767 (job 154100415094, on FENRIR). The install log
  on FENRIR isn't readable from NIFELHEIM, so that half stays unchecked.
- **Test** `dashboard/status/execution-policy.test.ts`.

### 2026-12-17 Local symlink evaluation on each runner

- **Why** after the junction preload, FENRIR still failed with error 1463,
  "its type is disabled": pytest's `pytest-current` link in songfactory and
  mp3-upscaler, and a `package.json` link in aspirationstyle. The error means
  a class of `SymlinkEvaluation` is off. NIFELHEIM has local links on and passes.
- **Change** `runner/symlink-evaluation.ps1` prints the setting in the install
  log and runs `fsutil behavior set SymlinkEvaluation L2L:1` when local links
  are off. A refusal, such as from a group policy, leaves a warning.
- **Open** SYM01: a FENRIR install log shows the setting, and a pytest job passes there.
- **Probe** guitar-upscale Deploy site run 49962856528 failed 3 times on
  FENRIR-4 in `opennextjs-cloudflare build`: "UNKNOWN: unknown error, stat"
  (errno -4094) through the directory symlinks Next makes in
  `.next\standalone`. libuv reports error 1463 as UNKNOWN. `runner/link-probe.ps1`
  reads a file through a fresh absolute symlink, a relative symlink and a
  junction, prints the runner, the elevation and the setting, and fails with
  an error that names the PC. The install runs it after the fix and warns.
  The Link probe workflow of the private `workspace` repo runs it in 16 jobs
  on the local Windows runners each day and on dispatch, since runners carry no
  PC label and the org runner group serves private repos only.
- **Found** workspace Link probe run 50042233553: on FENRIR-3 and FENRIR-4,
  elevated, both symlinks failed with "its type is disabled" while the
  junction passed, and `fsutil behavior query SymlinkEvaluation` printed
  "Error 2: The system cannot find the file specified." `symlink-evaluation.ps1`
  looked only for a DISABLED line, so it skipped the fix there. NIFELHEIM-6
  passed and shows local links ENABLED. The script now sets `L2L:1` unless the
  query reads ENABLED, and the probe prints the registry values behind it.
- **Round 2** Link probe run 50045546082, after the install of #330: FENRIR-2
  shows `SymlinkLocalToLocalEvaluation = 1` and the L2L line ENABLED, then
  "Error 2" at the next class, and both symlinks still fail. The other three
  values are missing. A failed query now writes all four, `L2L:1 L2R:0 R2L:0
  R2R:0`: each remote class off is the strict choice, and CI needs none. A
  reboot may be needed before the kernel reads them.
- **Verified** SYM02: after #331, with no reboot, workspace Link probe run
  50048274087 passes on FENRIR-4 with all four values written, and
  guitar-upscale Deploy site run 50175954161 passes its cloudflare job on
  FENRIR-4.
- **Test** `dashboard/status/symlink-evaluation.test.ts`.
- **Test** `dashboard/status/old-links.test.ts`.
- [x] JUNC01: the preload, the cleanup and the test. Depends on: none.
- [x] JUNC02: a Release passes `pnpm install` on FENRIR. Depends on: JUNC01.
      Evidence: suno-download
      [Release run](https://github.com/workbench-soft/suno-download/actions/runs/51627927250) ran its
      build job on FENRIR-4 on 2026-12-24, and `pnpm install --frozen-lockfile`
      finished in 21 s.

### 2026-12-17 The PC's mise shims leave the job PATH

- **Why** memories Desktop release run 49989776958 stopped on FENRIR-3 in
  "Publish the update manifest". A bash step ran jq from
  `$RUNNER_TEMP/installer`, where no `mise.toml` pins jq. The jobs' shim in
  `C:\ci\_mise\shims` then looked further down PATH and found the PC's shim
  in `%LOCALAPPDATA%\mise\shims`, which `.path` took from the User PATH:
  "`mise x` resolved jq to ...\mise\shims\jq.exe, which is another shim".
- **Why not NIFELHEIM** its `.path` holds the same folder, but WinGet's own
  jq in `WinGet\Links` comes first, so publish passed on NIFELHEIM-6 in run
  49826075128. FENRIR has no WinGet jq.
- **Changes**
  - `runner/job-path.ps1` builds `.path` and drops each `mise\shims` folder
    that isn't one of the tool folders.
  - `runner/mise-ci.toml` pins `jq = "1"`, so the jobs' shim finds its own jq.
- **Limits** a runner reads `.path` at start: the count task reruns
  `runner/install.ps1` and restarts each runner once it is idle.
- **Open** SHIM01: a memories Desktop release passes publish on a FENRIR runner.
- **Test** `runner/job-path.test.ps1`, in the Runner bootstrap workflow.
