# local-ci

## Add a CI runner with one command

On a fresh Mac, paste into Terminal:

```sh
/bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/workbench-soft/local-ci/main/setup-runner.sh)"
```

On a fresh Windows 10/11 Intel or AMD 64-bit PC, paste into PowerShell:

```powershell
& ([scriptblock]::Create((irm https://raw.githubusercontent.com/workbench-soft/local-ci/main/setup-runner.ps1)))
```

Setup automatically chooses Lite (8 GiB free) or Full (20 GiB on Mac,
35 GiB on Windows). Rerun the **same command** to upgrade the same registered
runner when more disk space is available. Lite skips Android and heavy tools.
Setup opens GitHub in your browser,
checks active `workbench-soft` membership and registers one runner. Finish
GitHub sign-in, any two-factor/SSO check and the computer approval. Accept
the OS administrator prompt when it appears. There is no registration token
to copy and no requirement to be an organization owner.

On first enrollment, wait for **Ready**: setup confirms that GitHub reports
the runner online.
On a repeat setup, **Runner service is running. Registration:** confirms
that the local runner service is running; it does not repeat the GitHub
online check. If jobs still do not arrive, see
[registered but offline](docs/member-runner.md#recovery-and-removal).
Windows starts the runner at boot; macOS runs it while your user is signed
in. Keep the computer awake and connected during builds. Rerunning reuses
the tools and preserves existing registrations.

The [setup page](https://workbench-soft.com/runners/) includes copy buttons
and live service availability. The organization owner must enable the
[enrollment service once](https://github.com/workbench-soft/workbench-soft.github.io/tree/main/apps/runner-enrollment#owner-setup).
Until that is done, the command stops before installing tools.

See the [member runner guide](docs/member-runner.md) for supported computers,
disk space, installed tools, startup, recovery and removal. These commands
leave the older development setup and its runners in place.

## Development workstation setup

One script gives a Mac or a Windows PC the same dev tools. A second script can
then make the machine a self-hosted GitHub Actions runner. CI of the
`workbench-soft` repos then builds there for free. Software that IT manages
stays out of both.

On a Mac, paste this line into Terminal. It installs Homebrew when it is
missing, which brings Git, clones this repo to `~/Documents/Dev` and runs the
installer:

```sh
d="$HOME/Documents/Dev"; command -v brew >/dev/null || [ -x /opt/homebrew/bin/brew ] || /bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"; mkdir -p "$d"; if [ -d "$d/local-ci" ]; then git -C "$d/local-ci" pull --ff-only; else git clone https://github.com/workbench-soft/local-ci.git "$d/local-ci"; fi; "$d/local-ci/install.sh"
```

On Windows, paste this line into PowerShell. It installs Git when it is
missing, clones this repo to `%USERPROFILE%\workbench-soft` and runs the
installer:

```powershell
$d = "$env:USERPROFILE\workbench-soft"; if (-not (Get-Command git -ErrorAction SilentlyContinue)) { winget install --id Git.Git --exact --source winget --silent --accept-source-agreements --accept-package-agreements; $env:Path = [Environment]::GetEnvironmentVariable('Path', 'Machine') + ';' + [Environment]::GetEnvironmentVariable('Path', 'User') }; if (Test-Path "$d\local-ci") { git -C "$d\local-ci" pull --ff-only } else { git clone https://github.com/workbench-soft/local-ci.git "$d\local-ci" }; powershell -NoProfile -ExecutionPolicy Bypass -File "$d\local-ci\install.ps1"
```

A member of the `workbench-soft` org pastes this line instead, in a normal
PowerShell window, not an admin one. It runs
[bootstrap.ps1](bootstrap.ps1): Git, the GitHub CLI, the GitHub login, the
clone of the private `workspace` repo into `C:\WBS`, then its restore, which
runs this installer and sets up the rest of the PC behind two admin prompts:

```powershell
irm https://raw.githubusercontent.com/workbench-soft/local-ci/main/bootstrap.ps1 | iex
```

- **What you get** the tools below, then
  [git-aliases](https://github.com/workbench-soft/git-aliases) and
  [agent-skills](https://github.com/workbench-soft/agent-skills) cloned beside
  this repo and installed: the git aliases, the agent skills, the agent
  hooks and the spoken turn end. A Mac also gets gh-review-notify, and an
  account that can read agent-skills-private gets its skills too.
- **Questions** the git name and email, a GitHub login, the language of the
  skills. Answer no to the runner question on a machine that only develops.
- **Already there** an app or a tool installed by hand or by IT stays. The
  run goes on, and its last lines list what it skipped.
- **Mac** Homebrew asks for the Mac password and needs an admin account. The
  `twg` installer asks you to accept the Atlassian terms.
- **Run it again** each script skips the pieces already in place.
- **Old name** the `mac-setup` address redirects here.

## Screenshots

<p><img src="docs/screenshots/01-status.png" width="400" alt="Whether CI is fine, what needs a hand, and what builds now">
<img src="docs/screenshots/02-latest-runs.png" width="400" alt="The latest runs of every repo, with where each one built"></p>
<p><img src="docs/screenshots/05-trends.png" width="400" alt="Runs a day by result, build time and the wait for a runner">
<img src="docs/screenshots/03-phone.png" width="200" alt="The verdict and what needs a hand, at phone width"></p>

`mise run demo` takes them again from `next dev`, with made up runs and runners from `dashboard/demo/fake-github.ts`.

## CI runner

The last question of each installer is whether to register the machine as a
runner. The runner scripts also work alone:

| Machine | Script               | Labels                                      | Starts                                        |
| ------- | -------------------- | ------------------------------------------- | --------------------------------------------- |
| Mac     | `runner/install.sh`  | `self-hosted, macOS, ARM64, android, local` | launchd service while logged in               |
| Windows | `runner/install.ps1` | `self-hosted, Windows, X64, local`          | scheduled task at boot, before anyone logs in |

- **Token** the script gets a registration token from `gh api`. A login
  without the `admin:org` scope gets the runner settings URL to copy a token
  from. An admin window can't read the gh login from the Windows credential
  store, so `Start-AsAdmin` in `windows\boot-task.ps1` hands it over in a file
  encrypted for the user, which the admin window reads into `GH_TOKEN` and
  deletes.
- **API quota** a login gets 5000 GitHub API calls an hour, shared with the
  status page. The script waits for the reset when fewer than 50 are left and
  tries the release lookup 3 times.
- **Checksum** the script checks the download against the SHA256 in the
  runner release notes.
- **After a reboot** the Windows runner starts at boot as you, before anyone
  logs in. Setting that up takes admin rights, so the script asks Windows once.
- **Priority** the boot task runs at normal priority, and `Runner.Listener`
  and `Runner.Worker` start above normal through their `PerfOptions` key in
  the registry. At 100% CPU they still reach GitHub, where below normal
  runners went offline. Build steps run at normal, and a job that asked for
  `heavy` runs below normal, so a Gradle, Cargo or Tauri build leaves the
  CPU to browser tests and other light jobs.
- **Watchdog** a runner that GitHub shows offline 10 minutes after its task
  started gets a restart: from the update task every 5 minutes, and from
  `START.cmd`. `windows\runner-watchdog.ps1` holds the check.
- **Errors and log** the admin window of `runner\install.ps1` stays open on
  an error until you press Enter. Each admin run writes its output to
  `~/actions-runner/install.log`.
- **Git Bash** the task starts `start.cmd`, which puts Git Bash first on PATH.
  Without it `shell: bash` would get the WSL bash from WindowsApps.
- **My PRs on a headless dashboard** optionally set `LOCALCI_PR_AUTHOR` to
  your GitHub username in `dashboard/.env.local`. This avoids a browser-page
  delay while the boot-time service tries to identify the interactive GitHub
  login; the author is validated before searching. Without it the signed-in
  `gh` account is used as before.
- **GitHub access** jobs on Windows see mise and `~/.gitconfig`. The `gh`
  login in the Windows credential store stays out of reach, so use the job's
  `GITHUB_TOKEN`.
- **Several runners** a runner takes one job at a time. Windows gets 4
  runners and a Mac 1, so Windows builds 4 jobs at once. `RUNNER_COUNT` picks
  another number. Jobs speed up only when the workflow splits its work into
  jobs or a `matrix`.
- **Count from the page** on Windows the Runners card of the status page
  sets the count and shows the count this PC suits: 1 runner per 4 logical
  processors and per 4 GB of memory past 8 GB. Apply saves it in
  `~/actions-runner/runner-count` and starts the task
  `GitHub Actions runner count (workbench-soft)`. The task runs
  `runner\install.ps1` as admin in a window on your desktop.
- **Tool cache** the runners share `~/actions-runner/_tool`, so a `setup-*`
  action downloads node, Java or Python once per machine. A rerun of the
  script moves old runners onto it.
- **pnpm store** every job uses the machine's pnpm store through
  `pnpm_config_store_dir`, so `pnpm install` downloads a package once. On
  Windows it is `C:\ci\_pnpm-store`, and jobs copy packages from it, since a hardlink shared with
  another checkout fails reads with `EBUSY` while that checkout deletes.
- **Own mise** jobs on Windows install and run their tools from
  `C:\ci\_mise`, with `runner\mise-ci.toml` as their global config. The PC's
  own mise tools stay out of the jobs, so a session that holds or swaps one
  can't fail a build. A tool every job needs without a repo pin goes in
  `mise-ci.toml`, then run the runner script again.
  The config pins `ccache` for Android C++ builds, so a launcher kept by CMake
  resolves to the CI tool rather than another shim on the PC's PATH.
- **gh retries** bash steps run `runner\gh` first, copied to
  `%USERPROFILE%\actions-runner\bin`. It retries a `gh` call whose
  connection to GitHub failed, and returns any HTTP error at once.
- **Defender** `windows\defender-exclusions.ps1` holds every Defender
  exclusion: the runner folders, `C:\ci`, `DEV_DIR`, the Gradle, Cargo,
  sccache, pnpm, npm, uv and mise caches, the Android SDK in `C:\Android\Sdk`
  and `%LOCALAPPDATA%\Android\Sdk`, the emulators in `%USERPROFILE%\.android`,
  plus the folders in `GRADLE_USER_HOME`, `UV_CACHE_DIR`, `ANDROID_HOME`,
  `ANDROID_SDK_ROOT`, `CARGO_HOME`, `RUSTUP_HOME`, `CARGO_TARGET_DIR` and
  `MISE_DATA_DIR`. The runner script calls it, and it also runs alone. A
  runner PC reruns it within 5 minutes of a change. Add a path there.
  `RUNNER_DEFENDER_EXCLUSIONS=off` skips it.
- **Awake at night** `runner\stay-awake.ps1` sets sleep and hibernate on
  mains power to never, so Modern Standby can't take the runners offline.
  The screen still turns off. `RUNNER_STAY_AWAKE=off` skips it.
- **Keep builds on the SSD** the work root, the tool cache, the Gradle home
  and the pnpm store hold many small files, so keep them on an SSD. On the
  org PC that is C:, since D: is a hard disk on USB. `RUNNER_WORK_ROOT`
  names another work root on a PC with a second SSD.
- **uv cache** the update task runs `uv cache prune` once a week, when no
  program runs from the cache, in practice right after a boot. The org PC
  keeps the cache in `C:\uv-cache`, through `UV_CACHE_DIR` and
  `%APPDATA%\uv\uv.toml`.
- **Free C:** `scripts\person-steps\free-c-drive.ps1` deletes the stale
  folders of the org PC: old `_work` folders, old uv and Gradle caches. It
  skips a folder that a runner or a running program still uses, and
  `-DryRun` prints the plan.
- **Long paths** the script sets `git config --global core.longpaths true`
  and, in an admin run, `LongPathsEnabled` in the registry. `node_modules`
  and the `.open-next` cache hold paths over 260 characters.
- **Work folder clean** the Windows job-start wrapper launches cleanup with
  RemoteSigned scoped to its own PowerShell process, without changing system
  policy. Before each job, `runner\clean-work.ps1` deletes the
  runner's repo checkouts in `C:\ci\<n>` unused for 3 days, and all but the
  current one when the drive has under 100 GB free. `RUNNER_CLEAN_DAYS` and
  `RUNNER_CLEAN_MIN_FREE_GB` change the limits. One background delete per
  runner empties its `_trash-*` folders, at below normal priority while the
  drive has room. WMI starts it, so it outlives the job, and it logs each
  folder to `clean-work-trash.log` in `C:\ci\<n>`. It also
  deletes the emulator's `.qcow2` overlays in `%LOCALAPPDATA%\Temp\AndroidEmulator`
  untouched for a day.
- **Kept app folders** the hook also removes the folders apps keep between
  jobs in `~/actions-runner/_tool` and `C:\ci\<n>\_tool`, such as
  `tickalot-modules\NIFELHEIM-2`, once unused for 7 days, or for a day under
  100 GB free. `RUNNER_TOOL_CLEAN_DAYS` changes the limit, and the
  `setup-*` tools stay.
- **Automatic emergency cleanup** when the C: drive drops below 2 GB free, the
  five-minute update task runs the existing CI cleanup, but only while all CI
  workers are idle. It never kills an active build, and waits at least 30 minutes
  between attempts. If the updater is not running, use `CLEAN-CI.cmd`.
- **Clean by hand** double click `CLEAN-CI.cmd` in the repo root to empty
  `C:\ci` at once. The runners stop for a few seconds, and the old files
  delete in the background at idle priority.
- **Folders** the first runner sits in `~/actions-runner/workbench-soft`, the
  next in `workbench-soft-2` and up. `RUNNER_ORG` picks another org.
- **Fewer runners** on Windows a lower count removes the runners above it
  from GitHub, with their boot tasks and folders. A runner on a job goes once
  the job ends. Removal needs `gh` with the `admin:org` scope. On a Mac a
  lower `RUNNER_COUNT` leaves the extra ones registered.
- **In a workflow** `runs-on: [self-hosted, local]` takes whichever machine is
  on. A job that needs macOS asks for `[self-hosted, macOS]`.
- **Heavy lane** the first 2 Windows runners also carry `heavy`. A job that
  runs Gradle, Cargo or Tauri asks for `[self-hosted, heavy]`, so at most 2
  such builds share the PC. 8 at once made a 10 minute release take 50.
  `RUNNER_HEAVY_COUNT`, or a number in `%USERPROFILE%\actions-runner\runner-heavy-count`
  that the update task keeps, picks another number. This PC runs 3. A rerun
  of the script fixes the labels on GitHub through `gh`.
- **Action cache** the runners copy each action's zip from
  `~/actions-runner/_actions-cache` in place of a download, so "Set up job"
  stops fetching `checkout` and the rest for each job. The runner only reads
  the folder. `runner/cache-actions.ps1` fills it from the `uses:` lines of
  the workflows under `DEV_DIR` and from the runner logs, through the GitHub
  API with the `gh` login. `runner/install.ps1` runs it and stops it after
  15 minutes, or `RUNNER_CACHE_MINUTES`. Run it again after a workflow pins
  a new action version.
- **Busy runners** `runner/install.ps1` restarts an idle runner at once. A
  runner with a job restarts through `runner/restart-when-idle.ps1` once
  the job ends, in the background, so the install and the update task go on.
  Its log is `restart-when-idle.log` in the runner's folder.

## Start the CI

Double click `START.cmd` in the repo root. It moves the code to the newest
release and installs what changed, starts each runner and the page that isn't
running, then opens `http://localhost:4280`.

- **Same install as the task** it runs `windows\update.ps1`, and waits while
  the update task installs.
- **Admin prompt** shows when an installer runs or Windows refuses to start a
  task.
- **First run** it builds the page and adds the update task. Without a runner
  task, it names `runner\install.ps1`.

## Cloud runners first

Jobs build on enabled cloud providers, then GitHub runners within their
free allowance, then on this PC. Blacksmith is paused by default. The status page server sets three variables in
each private repo, and each job reads one:

```yaml
runs-on: ${{ fromJSON(vars.CI_HEAVY_RUNNER || '["self-hosted","heavy"]') }}
```

| Lane                        | Variable            | 1                         | 2         | 3                | 4                        |
| --------------------------- | ------------------- | ------------------------- | --------- | ---------------- | ------------------------ |
| Light: lint, tests          | `CI_RUNNER`         | Blacksmith 2 vCPU         | Oracle VM | `ubuntu-latest`  | `[self-hosted, local]`   |
| Heavy: Gradle, Cargo, Tauri | `CI_HEAVY_RUNNER`   | Blacksmith 4 vCPU         |           | `ubuntu-latest`  | `[self-hosted, heavy]`   |
| Windows builds              | `CI_WINDOWS_RUNNER` | Blacksmith 2 vCPU Windows |           | `windows-latest` | `[self-hosted, Windows]` |

- **Provider controls** the Cloud runners card saves Blacksmith and Oracle
  independently for the organization in `LOCALCI_CLOUD_PROVIDERS`. Blacksmith
  defaults off; Oracle defaults on. The active router applies the saved policy.
- **Blacksmith** requires explicit enablement, an active app installation and
  known usage. The router stops at no more than 2700 of 3000 free minutes;
  `BLACKSMITH_BUDGET` in `dashboard\.env.local` may lower that stop. Routing
  is not a provider-side spending cap. Pause external paid services separately.
- **Oracle** `./runner/oracle-vm.sh` creates the Always Free Ampere A1 VM
  through the `oci` CLI. It retries until Sydney has a free host, then runs
  `./runner/oracle.sh ubuntu@<vm address>` on it. Heavy
  and Windows jobs skip it, since Android and Windows don't build on ARM.
  Its job start hook, `runner/clean-work.sh`, removes old checkouts and logs,
  and empties the download caches under 25 GB free.
- **GitHub** the org gets 2000 free minutes a month, Windows counted twice
  and macOS 10 times. The page reads every repo from the billing API, adds
  the jobs running on GitHub now, and stops 300 minutes short, at 1700.
  `GITHUB_FREE` and `GITHUB_MARGIN` in `dashboard\.env.local` change it.
- **Stuck** a job queued on Blacksmith for 5 minutes turns Blacksmith off for
  an hour, and its run starts again on the next runner in line.
- **Off** `CLOUD_ROUTER=off` in `dashboard\.env.local` stops the router. The
  variables keep their last value.
- **Fixed jobs** a job that needs files or a login on this PC keeps its PC
  labels, such as `translate` of guitar-upscale.

## CI status page

`http://localhost:4280` shows what builds on this PC and what waits on GitHub.
The page starts with Windows and opens in the browser at each logon. Set it up
once, from the main checkout:

```powershell
.\dashboard\install.ps1
```

- **Answers first** the top of the page says whether CI is fine: CI is fine,
  CI is building, CI needs a hand or CI is down, with four numbers beside it.
  Needs a hand lists each failed newest run, stopped runner and long wait,
  with recovery guidance and applicable actions.
- **Runner recovery** Copy the start command appears only for a Ready boot
  task with no detected listener or worker. It does not restart a task that
  already runs. Missing or conflicting task state gets diagnostic guidance.
  For an idle runner with
  a matching waiting job, compare Runners → Details with Running now and
  inspect the runner logs if the wait persists. A long queue alone does not
  prove the runner is offline or needs a restart.
- **Builds** shows queued releases and deployments first. For each active
  job, read the workflow, job type, runner name, current step and elapsed
  time. Jobs without a reported runner stay separate. Expand the other
  queued jobs, pull requests or cloud controls when you need them.
- **Prioritize release** asks Archon for one extra Windows runner on this
  PC. It follows the selected release on main. GitHub assigns a compatible
  job from that repository. Remove priority stops further requests.
- **Stop and Purge** each run gets a Stop button to force cancel it, so its
  runner is free at once. The button reads Stopping, then Stopped. A Purge
  button force cancels a run and deletes it from GitHub with its logs.
  Purge loaded runs previews the count and repositories, then purges only
  those exact loaded matches. Older and later runs stay untouched. Load the
  next set and confirm again to remove more. Stop remaining ends the operation
  after the current batch; completed deletions have no undo. Failed status
  checks offer Check stop status; failed step details offer Retry timings.
- **Rerun failed builds** the Status tab offers `Rerun build` to rerun the full
  workflow, or `Retry failed jobs` to rerun only the failed jobs. The Releases
  tab also has `Rerun build` for errored releases. The server's GitHub token
  needs Actions write access, and the browser doesn't get the token.
- **Replaced builds** GitHub cancels the older run of a workflow and branch
  through `concurrency` in Checks and Release. The server cancels the rest:
  an active build only when a newer
  push builds a different commit in the same repo, workflow, branch and event.
  Closing a PR alone keeps the build. Failed Checks stop releases of the same
  commit. The cancellation history links the causing build, commit and PR.
  Requests are saved before GitHub is called. `CANCEL_SUPERSEDED=off` in
  `dashboard\.env.local` turns it off. A rerun of the install script keeps it.
- **Old artifacts** each time a run finishes, the server deletes the
  artifacts of that repo the org no longer needs: all of a run that passed,
  failure evidence older than 24 hours, and all but the newest of each name. A commit id in a name counts
  as the same name, and artifacts of runs still going stay. `PRUNE_ARTIFACTS=off`
  in `dashboard\.env.local` turns it off.
- **Release** a run that published a release links to it in the Release
  column.
- **Status tab** opens by default at `http://localhost:4280`. A key in
  Housekeeping at the foot says what each color means, and red marks errors
  only. Machine chips in the top bar show one machine on every tab: This PC,
  Oracle, Blacksmith or GitHub. A stopped run says why: each force cancel, from the page or from
  the sweep, writes its reason to `dashboard\cancel-reasons.jsonl`.
- **Apps and sites** live in Archon, the launcher in `workspace`: its Apps
  tab builds, installs and releases each app, its Sites tab deploys each
  site. A line in Housekeeping points there.
- **Trends tab** `/?tab=trends` charts the org's CI: runs a day by result,
  the share that failed, the build time, the wait for a runner, the steps that
  fail most and each machine. It reads 90 days from the GitHub API once, then
  the new runs every 10 minutes, into `dashboard\run-history.json`. No
  account or service is needed. The same numbers sit in the cards: each run
  shows its usual time, and the Runners card each machine. A damaged history
  file starts a fresh backfill.
- **Errors** a failed run names its failed job and step, linked to the log.
- **Links** the branch and the PR of each run open on GitHub.
- **Opens** after the install build, and at logon through a shortcut in the
  Startup folder. Delete `local-ci dashboard.lnk` there to stop it.
- **Token** the boot task can't read the gh login, so the script copies
  `gh auth token` into `dashboard\.env.local`.
- **Rerun** after a `git pull` or a new gh login. The script builds the new
  page beside the running one, then swaps them. The old page keeps cancelling
  replaced builds until the swap, and stays when the build fails.
- **In the launcher** the CI tab of the Workbench launcher frames the page.
  Other sites can't frame it, so none can steer a click onto Stop.
- **Develop and test** in `dashboard`, `mise x -- pnpm dev` serves the page on
  port 4281 and cancels no run. `mise x -- pnpm typecheck` and
  `mise x -- pnpm test` are the checks, and `mise run lint` at the repo root
  lints the page, the scripts and the Markdown.
- **Before a push** `.githooks/pre-push` runs `mise run lint` and stops a push
  that fails it. A new clone turns it on once with
  `git config core.hooksPath .githooks`.
- **CI** `.github/workflows/checks.yml` runs those checks, a build, shellcheck,
  shfmt, markdownlint and a parse of each `.ps1` file on `windows-latest`. It
  runs for each push to `main` and each PR.
- **Logs** `dashboard\dashboard.log`.

## Releases

Each qualifying push to `main` gets a release on the
[Releases page](https://github.com/workbench-soft/local-ci/releases), such as
`v2026.10.30.1`. Its notes list the commits since the release before.
`START.cmd` and the update task install the newest release.

- **Source** `release.yml` starts from a main push or manual run. Checks report independently.
- **Publication** the workflow verifies the current main revision immediately before publishing its tag and notes.
- **Cancellation** newer revisions supersede older releases. A failed check on the same revision does not stop a release.

The org's apps and sites ship from Archon, the launcher in `workspace`. The
Status tab keeps one storage button:

- **Clean old APK releases & artifacts** previews, then deletes after a
  confirm, the finished Actions artifacts of the org repos and old APK releases
  of the shared releases repo. The newest APK release of each app stays, and
  so do runs, logs, drafts, prereleases and non-APK releases.

Cleanup needs a token with Actions write
on the app repos and Contents write on the releases repo.

## Updates by themselves

The Windows PC installs each new release on its own. The `local-ci update`
task runs every 5 minutes and at logon, so a release lands within 5 minutes.

- **What it runs** `windows\update.ps1` moves the checkout to the newest
  release tag. Then it runs `dashboard\install.ps1` or `runner\install.ps1`
  when their files changed.
- **Turn it on** double click `START.cmd` once. `dashboard\install.ps1` and
  `windows\update.ps1 -Register` add the task too.
- **One at a time** the task and `START.cmd` share a lock file,
  `~/.local-ci/install.lock`. The task skips its turn while the lock is held.
- **Log** `~/.local-ci/update.log`.
- **Local edits** the merge stashes an edited file, such as `TODO.md`, and
  puts it back after. An edit that clashes with the release stays in the
  stash, and `update.log` says so.
- **Skipped** a checkout on another branch and the dev tools of the root
  `install.ps1`.

## Windows

[winget](https://learn.microsoft.com/windows/package-manager/winget/) stands in
for Homebrew. It installs git, gh, mise, fzf, jq, shellcheck, shfmt, mkcert,
VS Code, Docker Desktop, Claude, the Android platform tools and the Swift
toolchain, which runs the iOS logic tests of `spotthecam` (`mise run test:swift`).
A Mac gets Swift with Xcode. npm adds
`agent-browser`.

`install.ps1` leaves out the Mac only pieces:

- **Oh My Zsh** the PowerShell 7 profile gets `mise activate pwsh` in its
  place. Windows PowerShell 5.1 reaches node and pnpm through the mise shims on
  PATH.
- **Maccy** Windows has its own clipboard history under Win+V.
- **terminal-notifier and gh-review-notify** both depend on macOS
  notifications.
- **twg** its installer is a bash script for macOS.

- **Repos** land in `WBS_ROOT`, by default the folder that holds the
  `local-ci` clone. `DEV_DIR` still works in its place.
- **Line endings** git gets `core.autocrlf input` on top of the Mac config.
  Checkouts keep LF, so bash scripts run on the Windows runner.

## Homebrew (Mac)

[brew.sh](https://brew.sh) is the source. A Mac without Homebrew gets it from
the script first.

| Formula                                                                 | Why                                                                                                                                             |
| ----------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| [git](https://formulae.brew.sh/formula/git)                             | newer than the one Apple ships                                                                                                                  |
| [gh](https://formulae.brew.sh/formula/gh)                               | GitHub CLI                                                                                                                                      |
| [mise](https://formulae.brew.sh/formula/mise)                           | node, pnpm, yarn and Python 3.15 versions per project. On Windows a `python3` forwarder in `.local/bin` of the home folder runs the same Python |
| [fzf](https://formulae.brew.sh/formula/fzf)                             | the branch picker behind `git sb`                                                                                                               |
| [jq](https://formulae.brew.sh/formula/jq)                               | git-aliases and gh-review-notify read JSON with it                                                                                              |
| [shellcheck](https://formulae.brew.sh/formula/shellcheck)               | `lint.sh` in git-aliases calls it                                                                                                               |
| [shfmt](https://formulae.brew.sh/formula/shfmt)                         | the same `lint.sh` formats with it                                                                                                              |
| [terminal-notifier](https://formulae.brew.sh/formula/terminal-notifier) | gh-review-notify shows macOS notifications with it                                                                                              |
| [mkcert](https://formulae.brew.sh/formula/mkcert)                       | HTTPS certificates for local servers                                                                                                            |
| [agent-browser](https://agent-browser.dev/)                             | a browser that coding agents drive                                                                                                              |

| Cask                                                                           | Why                         |
| ------------------------------------------------------------------------------ | --------------------------- |
| [visual-studio-code](https://formulae.brew.sh/cask/visual-studio-code)         | editor                      |
| [docker-desktop](https://formulae.brew.sh/cask/docker-desktop)                 | containers                  |
| [maccy](https://formulae.brew.sh/cask/maccy)                                   | clipboard history           |
| [claude](https://formulae.brew.sh/cask/claude)                                 | the Claude desktop app      |
| [android-platform-tools](https://formulae.brew.sh/cask/android-platform-tools) | adb, for testing on a phone |

## Node toolchain

[mise](https://mise.jdx.dev) sets the global versions:

```sh
mise use -g node@22 pnpm@latest yarn@1 python@3.15
```

[sccache](https://github.com/mozilla/sccache) wraps rustc through the global
mise env, so each worktree reuses the crates another one compiled:

```sh
mise use -g github:mozilla/sccache@0.19
mise set -g RUSTC_WRAPPER=sccache SCCACHE_CACHE_SIZE=20G
```

One npm global goes on top: the Copilot CLI,
[`@github/copilot`](https://www.npmjs.com/package/@github/copilot).

## Git

The script sets this global config:

```sh
git config --global color.ui true
git config --global push.autosetupremote true
```

- **Name and email** the first run asks for `user.name` and `user.email`. The
  script itself holds no personal data.
- **Aliases** come from
  [workbench-soft/git-aliases](https://github.com/workbench-soft/git-aliases).
  Its own `install.sh` adds the `include.path` and offers to source
  `git-sb.zsh`.
- **Why a separate wrapper** `git sb` can switch to a branch in another
  worktree. Only a shell function can `cd` the parent shell there.

## Shell

- **Oh My Zsh** from [ohmyz.sh](https://ohmyz.sh), with the default
  `robbyrussell` theme and the `git` plugin.
- **`~/.local/bin` on PATH** for the CLIs I write myself.
- **`mise activate zsh`** in `.zshrc`.

## My repos

They are private in `workbench-soft`, so the script logs into `gh` first. Then
`gh repo clone` puts each one in `WBS_ROOT`, or `~/Documents/Dev` when it is unset, and the repo's own
`install.sh` installs it:

| Repo                                                                   | What it gives                                                                        |
| ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| [git-aliases](https://github.com/workbench-soft/git-aliases)           | short git commands: `git sb`, `git db`, `git m` and more                             |
| [agent-skills](https://github.com/workbench-soft/agent-skills)         | Copilot skills: writing-style, review, create-pr, implement-ticket, address-comments |
| [gh-review-notify](https://github.com/workbench-soft/gh-review-notify) | a macOS notification for each new PR review comment, from a LaunchAgent              |

## GitHub CLI

```sh
gh auth login
gh extension install github/gh-stack
```

[gh-stack](https://github.com/github/gh-stack) handles stacked PRs.

## Teamwork Graph CLI

`twg` reads and writes Jira and Confluence, for you in the terminal and for
agents. The source is
[teamwork-graph.atlassian.com](https://teamwork-graph.atlassian.com).

```sh
bash <(curl -fsSL https://teamwork-graph.atlassian.com/cli/install)
```

- **Install** the installer puts `twg` in `~/.local/bin`. It asks you to accept
  Atlassian's terms and to log in.
- **Updates** it adds the `com.atlassian.twg.upkeep` LaunchAgent. That agent
  runs `twg upkeep` every 12 minutes to keep the CLI current.
- **Skip npm** the package there is too old to run.

## VS Code extensions

- [anthropic.claude-code](https://marketplace.visualstudio.com/items?itemName=anthropic.claude-code)
- [dbaeumer.vscode-eslint](https://marketplace.visualstudio.com/items?itemName=dbaeumer.vscode-eslint)
- [esbenp.prettier-vscode](https://marketplace.visualstudio.com/items?itemName=esbenp.prettier-vscode)
- [formulahendry.auto-rename-tag](https://marketplace.visualstudio.com/items?itemName=formulahendry.auto-rename-tag)
- [huizhou.githd](https://marketplace.visualstudio.com/items?itemName=huizhou.githd)
- [nrwl.angular-console](https://marketplace.visualstudio.com/items?itemName=nrwl.angular-console)
- [orta.vscode-jest](https://marketplace.visualstudio.com/items?itemName=orta.vscode-jest)

## MCP servers

[mcp-config.json](./mcp-config.json) wires the Atlassian and GitHub MCP
servers. The script copies it to `~/.copilot/mcp-config.json` when that file
is missing.

## Claude Code memory

[claude/MEMORY.md](./claude/MEMORY.md) holds notes that Claude Code reads in
every project:

- **pnpm version** mise pins it per repo, from `packageManager`.
- **`GH_PAGER=cat`** stops `gh` from opening a pager that hangs the agent.
- **Review asks** load the `review` skill from agent-skills first.

The script copies the file to `~/.claude/MEMORY.md` when that file is missing.
It also imports it at the top of `~/.claude/CLAUDE.md`. The agent-skills
installer adds the writing-style import to the same file.

## Left to do by hand

- **Secrets** live in Bitwarden Secrets Manager, project `workbench-soft`, and no dotfile holds them.
