# Changelog

## Unreleased

- **Pull requests** Open Code → My PRs in Archon. Local CI now skips the author lookup and PR search when loading builds.

- **Builds** See waiting releases first, then jobs on this PC and on named runners elsewhere. Each job shows its purpose, step and elapsed time.
- **Prioritize release** Request a temporary Windows runner for a queued release on main. Removing priority leaves running jobs alone.

- **CI tools** A job without administrator rights can take the tool lock while the elevated runner install uses it.
- **CI tools** The runner install waits for a job that installs its tools, and a job waits for the runner install. sccache is pinned to an exact version. `runner/install.ps1` loads its parts from `runner/setup/`.
- **Accessibility tests** each page state of the dashboard has its own test, and CI checks every test file under `dashboard` with accessibility-checks 0.2.16.
- **Larger text** the dashboard follows the text size set in the browser. Retry timings stays in view on a tablet-wide window, and the run filters fit a narrow phone.
- **Design system** The pinned design snapshot moves to `e984ef92`. No token value changes, so no screen changes.
- **Design system** The pinned design snapshot moves to `45b9b1a4`, with the current component catalog and guides. The dashboard looks the same.
- **Dashboard buttons** Copy, Purge loaded runs, Clean old releases, Retry timings and the runner count use the shared 44 px button. The buttons in the run rows stay compact.
- **Design system** The dashboard takes its spacing scale, weights, icon sizes and pill corners from the shared tokens. The values stay the same, and `dashboard/design/rollout.json` holds each decision.
- **Styles** `dashboard/app/styles.css` is now a list of topic files under `dashboard/app/styles/`. The rules and their order stay the same.
- **Design system** Move the pinned design snapshot to the approved revision `fd8fa469`. Token values stay the same.
- **Symlinks on FENRIR** the runner install also turns local symbolic links on when Windows answers the setting query with "Error 2: The system cannot find the file specified.", as FENRIR did while it refused every directory symlink. Such a PC gets all four classes written, with the remote ones off.
- **Link probe on Windows runners** each runner install, and a Link probe workflow in `workspace`, read a file through a fresh symlink and a junction, and fail with the PC's name when a job can't follow them. guitar-upscale's site deploy failed on FENRIR-4 with "UNKNOWN: unknown error, stat" under `.next\standalone`.
- **Design system** The cloud provider buttons take their 8 px gap from the shared control-gap token.
- **jq in Windows jobs** a job finds jq from any folder, and the PC's own mise shims leave the job PATH. Memories Desktop release run 49989776958 stopped on FENRIR-3 with "`mise x` resolved jq to `...\mise\shims\jq.exe`, which is another shim".
- **PowerShell steps on Windows runners** the runner install sets the machine execution policy to RemoteSigned when Windows blocks scripts, so FENRIR stops failing PowerShell steps with "running scripts is disabled".
- **Symlinks on Windows runners** the runner install turns local symbolic links back on when Windows has them off, so FENRIR stops failing with "The symbolic link cannot be followed because its type is disabled".
- **Design system** Pin the shared design snapshot and check it, with the raw-color baseline, in lint and the build.
- **pnpm on Windows runners** links packages with junctions in every step, so `pnpm install` stops failing on FENRIR with "UNKNOWN: unknown error, open". Each runner drops its old `node_modules` once.

- **Provider E2E typecheck** use the supported Playwright enabled-state assertion after the Blacksmith reload journey.

- Isolate both provider-toggle E2E journeys from the busy inventory, require confirmed saves, and cover held policy reads and budget recovery without changing the quota.

- CI: expose the built dashboard browser journeys through `mise run e2e`.

- Add reversible organization-wide Blacksmith and Oracle routing controls. Blacksmith defaults off, unknown usage cannot enable it, and known active Blacksmith runs are stopped when paused.

- Isolate each runner archive download in its own temporary directory. Failed downloads leave other partial files untouched.

- Give overlapping GitHub cache saves separate temporary files so they cannot corrupt or remove each other's pending snapshot. Clean up failed replacements.

- Bound member runner enrollment response streams to 16 KiB before buffering. Oversized responses are cancelled, and interrupted response bodies report a safe connection error.

- Separate Blacksmith minute calculations from GitHub reads and ledger writes. Billing and saved data stay unchanged.

- Regression tests cover duration rounding at minute and hour boundaries, clock skew, and waiting or pending runs.

- Separate member runner environment planning from filesystem writes. Invalid tool paths are rejected before creating runner directories; the allowlist and Windows cleanup hook stay unchanged.

- Split run history refresh, finished-run queries and job enrichment into focused modules. Public exports and saved history stay unchanged.

- Index failed checks by repo, workflow, branch and commit when matching releases; avoid scanning the failed checks for each active release. Cancellation and retry decisions stay unchanged.

- Cancellation log trimming replaces the old journal only after the shorter copy is written. An interrupted or failed trim leaves the saved cancellation reasons intact.
- The artifact pruner reads a fresh list before it deletes. A kept list, served while the page saved its GitHub budget, named artifacts already gone, and each cost another delete and a false line in the log.
- A run that passed leaves no artifact, and failure evidence stays 24 hours. Reports and screenshots of green runs filled the org storage, though nobody needs them once the run passed.
- Older artifacts get deleted when the status page is busy too. The page held back each delete for its GitHub minute budget, and the pruner waited for the repo's next finished run. A held-back repo now gets another pass 10 seconds later, with at most 5 deletes each.
- Windows Full runner provisioning runs a real mise-managed oxfmt format and check before startup. Fresh PCs repair an incomplete formatter installation once; registered runners are not force-repaired, and persistent failures stop setup rather than advertising readiness.

- Only the newest artifact of each name stays. Each time a run finishes, the status page deletes the older artifacts of that repo, so test evidence no longer fills the org storage quota. On 2026-12-11 the org held 3.3 GB of artifacts against the 500 MB of GitHub Free, and uploads failed main Checks in suno-download and tickalot.
- A path-filtered gate on `main` finishes when an unrelated commit lands after it. The sweep stops a main run only for a newer run of the same workflow, as the org rule says. On 2026-12-10 it force cancelled 4 of 4 main runs of `Kinetic spatial determinism` in `workbench-soft.github.io`, since the newer commits started no run of it. PR and feature branches keep the cross-workflow stop.
- A job's rust install no longer hangs on mise's own rustup shim. `runner/install.ps1` writes `CARGO_HOME` and `RUSTUP_HOME` into each runner's `.env`, `runner/mise-ci.toml` leaves `rustup` out of the shims, and the admin run calls the file behind the WinGet mise link, which an elevated process can't follow on Windows build 26300. On 2026-12-10 app-updater Release run 48470866685 hung 3 hours on FENRIR, and its install lock held every other rust install on the PC.
- A runner PC stays awake on mains power. `runner/install.ps1` runs `runner/stay-awake.ps1`, which sets sleep and hibernate on AC to never. On 2026-12-10 NIFELHEIM slept in Modern Standby from 04:21 to 09:14 Sydney with its network off, and the nightly Play bundles waited 4.5 hours for a runner.
- Defender also skips the Android SDK in `C:\Android\Sdk` and `%LOCALAPPDATA%\Android\Sdk`, the emulators in `%USERPROFILE%\.android`, the default uv cache, and the folders a PC names in `ANDROID_HOME`, `ANDROID_SDK_ROOT`, `CARGO_HOME`, `RUSTUP_HOME`, `CARGO_TARGET_DIR` and `MISE_DATA_DIR`. On NIFELHEIM the runners' SDK stayed scanned, and the `%LOCALAPPDATA%` one was excluded only by hand.
- The daily unattended upgrade on the Oracle VM no longer restarts the runner services. `runner/oracle.sh` adds a needrestart rule for `actions.runner.*`; on 2026-12-09 a restart cancelled a running acceptance job.
- The bash hook wrapper starts the heavy job priority step only on heavy runners, so `runner/clean-work.ps1` and `runner/install.ps1` keep within the source line gate.
- Jobs that ask for `heavy` run below normal CPU priority. The job-start hook asks GitHub for the job's labels and lowers its `Runner.Worker`, whose steps inherit the class. On run 48207801937 Android builds held the PC at 100% and the browser suites of `chatgpt-auto-continue` ran 3 to 5 times slower and failed. In a local test beside 48 busy loops, a light task got 30 to 50% of a core before and 87 to 90% after.
- Require revalidated GitHub inventory for storage cleanup; a rate-limited cached response cannot create a deletion plan. Isolate the synthetic cleanup confirmation scenario without disabling the dashboard request cap.

- Bound dashboard GitHub HTTP dispatch to four active slots and a rolling weighted minute budget, including conditional reads. Reserve write capacity, stop on explicit rate limits, account for possible in-flight primary charges, and log all outbound starts separately from paid calls.

- The status pages keep to 10% of the GitHub quota hour together: 8% on the PC that runs the org loops, 2% on each other one. Before, one page could take half. The ETag answers and the hour's spend survive a restart in `github-cache.json`; the 10:39 restart on 2026-12-09 paid 804 calls in 10 minutes. The run history reads 10 runs' jobs per 10 minutes, down from 40.
- The cancellation sweep, the cloud router, self-heal and the Play tick run on one PC, the holder of the `LOCALCI_LEADER` org variable, so FENRIR and NIFELHEIM no longer read and fix the whole org twice. Another PC takes over once the lease lapses for 6 minutes, and the self-healing card there names the PC that runs it.
- The status page reads the jobs of a running build at most once a minute, and of a waiting build only when it changes. Job answers stay out of the ETag cache, so the runs lists keep their ETags and an unchanged repo costs nothing. From 09:37 to 09:47 on 2026-12-09 these two paid 2668 calls.
- The status page sends no GitHub read once it has paid 300 calls plus its half of the hour so far, or while less than half the quota is left. It shows its last answer instead, and cancels and reruns still go. On 2026-12-09 it spent about 175 calls a minute after the reset and ran the gh login out in under 30 minutes.

- Start Windows runner cleanup through a Bash wrapper with process-scoped
  RemoteSigned so the default PowerShell execution policy does not abort jobs
  before checkout. Group Policy and the cleanup exit status remain enforced.

- The status page reads a queued run's jobs once while the run is unchanged, for up to 10 minutes, even when it has no jobs yet. Before, it read them each minute, and a run with no jobs on every load: 3990 jobs calls in 10 minutes after the 21:23 quota reset on 2026-12-08.
- The status page backs off below half the hour's GitHub quota instead of 30%, so agents on the same login keep at least half.
- The Trends history reads 40 jobs each 10 minutes instead of 120, and none while less than half the hour's GitHub quota is left. The budget line in `dashboard.log` no longer counts calls GitHub refused at 0 left, since they cost nothing.
- Verify runner wait and failed-job evidence for reruns, missing job timestamps and timed-out steps.

- The status page keeps the jobs of up to 2000 finished runs in memory, and drops the one unused longest. The old cap of 400 was smaller than one load, so every reload read the dropped jobs again: 3832 calls in 10 minutes on 2026-12-08.
- The status page keeps the jobs of finished runs in `finished-jobs.json`, so a restart no longer reads about 400 jobs calls again. With no tab open, the cancellation sweep reloads every 60 s instead of 20 s. Both cut calls from the GitHub login's 5000 an hour, which a PC restore ran out of on 2026-12-08.
- `dashboard/install.ps1 -Unattended` makes the Startup shortcut that opens the status page at logon, once per PC. The workspace restore runs it unattended, and the shortcut was missing after it.
- Rebuild CI Trends history if the saved JSON contains malformed run or job records.

- `bootstrap.ps1`, `install.ps1` and `install.sh` log in with the `admin:org` and `workflow` scopes that the runner install needs, and check the login with `gh auth token`. A plain `gh auth login` left the runner install asking for a token by hand.

- `install.ps1` keeps its helpers in `windows/install-helpers.ps1` and `runner/install.ps1` its release download in `runner/archive.ps1`, so both stay under their source line ratchet. main Checks failed after the restore fixes grew them.

- `install.ps1` checks the gh login with `gh auth token`, which reads it without the API. `gh auth status` failed on a spent API quota and sent the person through a new device login.

- Carry the gh login into each admin window that `Start-AsAdmin` opens, encrypted for the Windows user and deleted on read, since an elevated window can't read the Windows credential store. The runner, status page and update task installs had no token there. A dismissed admin prompt asks twice more.
- Wait for the GitHub API quota and retry the runner release lookup 3 times, where an empty quota stopped `runner\install.ps1` on a null `tag_name`.
- `install.ps1 -WingetOnly` installs only the winget programs, for the one admin phase of the workspace restore, and `-Check` lists the missing ones. The npm globals no longer make mise install every tool first, and a failed npm install warns and goes on to the git config.
- `bootstrap.ps1` stops in an admin window and asks for a normal one, since gh and the gcloud installer fail elevated. It sets `core.autocrlf input`, `core.symlinks` and `core.longpaths` before its first clone: Git for Windows checked every clone out with CRLF, and `runner/gh` failed shellcheck.

- Verify Trends comparison periods and history coverage at local midnight across both Sydney clock changes.

- Keep consecutive local calendar dates in Trends and machine statistics across daylight saving changes.

- Recognize LocalCI's successful guarded release publication in failure recovery without treating skipped or check-only steps as publication.

- Preserve the cancellation history link when another push starts after a run was cancelled.

- Move Pinater runner provisioning to the private `chatgpt-auto-continue` repo, since the org runner group serves private repos only. The runner bootstrap no longer runs the Pinater step.

- Run the independent desktop and narrow dashboard accessibility suites in two workers without reducing coverage.

- **Release freshness** recheck the latest Checks before publishing, including delayed callbacks and manual runs. Publish the tag with the release instead of pushing it separately.

- Reuse the source-line guard's mise setup in Windows scripts CI instead of setting up mise twice.

- Run Oracle runner cleanup regression tests on Linux in Checks, including runner isolation.

- Collect machine statistics directly and parse each run's build duration once.

- Calculate only the machine rows needed by the status page instead of the full Trends report.

- Parse run history creation dates once per refresh before sorting.

- Calculate Trends chart and workflow median and p90 with one sort per sample set.

- Restore formatter repair evidence on Windows by running the Bash cleanup trap in Bash, without weakening the release gate.

- Index Trends history by day once instead of parsing the same run dates for every chart day.

- Group Trends history in one pass without repeatedly copying growing arrays.

- Calculate workflow card median and p90 build times with one sort.

- Calculate the Trends tab failure rate without allocating or sorting build times.

- **Faster cached GitHub reads** the status page parses cached JSON directly, without rebuilding a response. ETag, quota and response handling stay the same.

- Keep cancellation recovery on its own row so status details and retry controls remain readable on desktop.

- Machine filters persist only after a page opens. Prefetching a filter link cannot change the selected machine or remove a run's recovery controls.
- **Accurate runner recovery** the dashboard offers Copy the start command only for a Ready task with no detected runner processes. Conflicting task state and an idle runner with a matching waiting job get diagnostic guidance instead of an ineffective start command. The runbook distinguishes queue evidence from a confirmed runner fault.

- **Fresh Windows images repair WinGet** runner setup updates missing, outdated or broken Windows Package Manager clients before installing the CI tools. Older clients can still point at Microsoft's retired download service; setup now verifies the supported version, refreshes the repaired package source and reports a blocked repair clearly.

- **One-command member runners** fresh Macs and Windows PCs install the CI toolchain and join the organization through guided GitHub sign-in. Active members do not copy runner tokens or need owner permissions. A separate enrollment app checks membership and the private runner group; an owner enables it once. Setup verifies runner downloads, preserves existing registrations and waits for the new runner to appear online.
- Purge loaded runs confirms an exact snapshot of the loaded matching runs, with
  count, repository scope, progress and Stop remaining. A refresh or filter
  change cannot add deletions; older runs need a new confirmation.
- Stop status checks have a deadline and a Check stop status recovery action.
  Step details preserve their last data on failure and offer Retry timings.

- **Failed builds stay visible** a green release callback that skipped publishing no longer clears a failed APK or deployment. The dashboard retains the real build and checks successful publication against its exact target revision and branch. Cancelled callbacks leave the failure visible while keeping automatic retries stopped. Release titles carry their target SHA so later main commits cannot be mistaken for recovery.

- **Smaller dashboard builds** runtime history, recovery state and repair checkout paths no longer add unrelated source and test files to server traces. CI installs only the Chromium headless shell used by the accessibility suite. The touched recovery modules stay under 100 lines while preserving their checks and public exports.

- **The Oracle runners keep their disk free** each Oracle runner now runs `runner/clean-work.sh` before a job. It removes checkouts unused for 3 days and runner logs older than 2 days, and under 25 GB free keeps only the current checkout and empties the download caches. On 2026-12-04 old checkouts and logs filled the 96 GB disk, and Checks failed with "No space left on device". The VM setup also installs the libraries Playwright's Chromium needs, and its apt installs no longer restart the runners mid-job.

- **Android builds find ccache** the runners pin the C++ compiler cache in their own mise config. Native builds no longer resolve the cache launcher to another shim and stop.

- **This PC starts the nightly Play bundles** the status page server starts the `bundles` job of the workspace `Store release` every 15 minutes, from 19:00 to 08:59 Sydney time, and logs each tick in `dashboard.log`. The GitHub cron fired once on the night of 2026-11-29, hours late, and 14 apps got no Play bundle. `PLAY_TICK=off` stops it.

- **Low disk at 100 GB** the job start hook treats a drive under 100 GB free as low, up from 60 GB: it keeps only the current checkout and drops kept app folders unused for a day. `RUNNER_CLEAN_MIN_FREE_GB` still changes it.

- **A busy runner no longer holds the update** a runner install restarts a runner with a job in the background once the job ends, and goes on. On 2026-11-30 the waits for two busy runners held the update task for over 40 minutes, so the new status page didn't install. The action cache step stops after 15 minutes, and each download after 2.

- **The status page says whether CI is fine** a band at the top reads CI is fine, building, needs a hand or down, with Building now, Waiting, Failed in 24 h and the failed share of 7 days beside it. Needs a hand lists each failed newest run, stopped runner and long wait, with its fix as a button: Copy the restart command, Retry failed jobs, Open the log line. A failed run now links to the log line of its failed step. The page takes the house look of Archon, in light and dark, and the runs table turns into cards on a phone.
- **Kept app folders stop piling up** the job start hook removes a folder an app keeps between jobs in the tool caches, such as node_modules or a native build of one runner, once it goes unused for 7 days, or for a day on a low disk. They held 94 GB of C: on 2026-11-30 with no rule that removed one. The `setup-*` tools stay.

- **C: gets its space back, builds stay on the SSD** the update task prunes the uv cache once a week, at a moment when no program runs from it. The old cache reached 86 GB. `scripts\person-steps\free-c-drive.ps1` deletes the stale build folders of the org PC, and leaves each one a runner or a running program still uses. Defender skips the folders in `GRADLE_USER_HOME` and `UV_CACHE_DIR`. D: of the org PC is a hard disk on USB, so no build folder moves there.

- **A push keeps the nightly Play bundle** a run started by hand, such as the nightly Play bundle the workspace starts, gets cancelled only for a newer run by hand. A push to `main` no longer replaces it.

- **Apps and sites move to Archon** the status page shows Status and Trends only, and Status opens first. The Releases tab built its app list from CI runs, so apps such as Guitar Upscale went missing, and its Release on CI, Build locally, Install and Deploy site buttons repeated Archon's Apps and Sites tabs. A line under the tabs points there. Clean old APK releases & artifacts moves to the Status tab.

- **The page leaves the GitHub limit to the agents** every GitHub read of the status page sends its ETag, so the run history, the workflow files and the Blacksmith count get free 304 answers too. A repeat history pass fell from 62 paid calls to 4. With no tab open it reloads every 60 s, below 30% of the quota every 2 minutes with the background counts paused, and `dashboard.log` shows the calls paid by kind every 10 minutes. The page took about 4600 of the 5000 calls an hour on 2026-11-26, and agents on the same token hit the rate limit.

- **GitHub limit no longer drained** the Blacksmith minutes count reads only the runs since its last pass, every 15 minutes. It read all 20,872 runs of November every 5 minutes, about 150 calls, and after a timeout every minute, which used up the 5000 calls an hour twice on 2026-11-26 and held up a Lumiere release.

- **One line for the org PC** `bootstrap.ps1` takes a bare Windows PC to the whole workspace from one pasted line: Git, the GitHub CLI, the login, the clone of `workspace` and its restore. `install.ps1` turns on `core.symlinks` and `core.longpaths` in the git config.
- **Trash delete outlives its job** the job start hook starts its `_trash-*` delete through WMI, so the end of the job no longer cuts it off with a folder half deleted. It goes on until a pass removes nothing, runs at normal priority when the drive is low, and logs each folder to `C:\ci\<n>\clean-work-trash.log`.
- **Trash cleanup script** `scripts/person-steps/delete-ci-trash.ps1` deletes the `_trash-*` folders the job start hook left in `C:\ci\<n>`, for when drive C fills up and builds fail with `ENOSPC`.
- **Emulator leftovers cleaned** each Windows job start deletes the `.qcow2` disk overlays the Android emulator left in `%LOCALAPPDATA%\Temp\AndroidEmulator` more than a day ago. A launch check that ends the emulator leaves one each time, and they reached 12 GB in 8 days.

- **Install Lumiere on LG TVs from LocalCI** a Releases toolbar button downloads the newest webOS `.ipk` and deploys it across the local network to paired LG TVs, using Lumiere's installer on the PC. First-time pairing stays in the double-click script.
- **No empty releases** a push that changes no code since the last release, such as a `TODO.md` edit, cuts no release, so the update task installs nothing new.
- **GitHub minutes read as used, not billed** the cloud card says `in finished jobs` where it said `billed`. GitHub Free charges $0 for them: the billing API shows the whole gross amount as discount, and past the 2000 GitHub cancels jobs in place of charging.
- **3 heavy runners** `runner/install.ps1` keeps the heavy count in `runner-heavy-count`, so an update no longer drops it back to 2. It also removes empty tool folders a half install left, which mise took as installed.
- **Restart between jobs** `runner\install.ps1` checks a busy runner every second in place of every 10, so it catches the gap between jobs and restarts it there. The PC keeps 6 runners.
- **Shorter cancellation history** the card shows the newest 100 cancellations, and the log keeps its newest 1000 lines once it passes 1 MB.
- **Instant tabs** a click on Releases, Status or Trends shows the tab's skeleton at once, in place of the old page frozen for about 5 seconds while the server reads GitHub.
- **Colors read at a glance** red marks errors only, a released app or a deployed site gets a green row, and a key under the tabs says what each color means. A cancelled run reads `stopped` and a skipped one `not needed`, both gray, each with a hover line. Oracle, Blacksmith, GitHub and This PC each keep a color of their own, none red, green, gray or yellow.
- **Machine filter** chips under the tabs show one machine on every tab: This PC, Oracle, Blacksmith or GitHub.
- **Light Windows jobs skip the heavy queue** once the cloud minutes run out, `CI_WINDOWS_RUNNER` points at `[self-hosted, Windows]`, any of the 8 PC runners, in place of the 2 heavy ones. The JS bundle of keeppad and the check of agent-skills-private waited up to 3 hours behind Gradle releases. The Tauri and Cargo jobs of memories and reddit-desk still ask for `heavy` on the PC.
- **Swift on Windows** `install.ps1` installs `Swift.Toolchain` with winget, so `mise run test:swift` of `spotthecam` runs on a new PC.
- **Shuttrix releases finish** the sweep no longer cancels a Shuttrix build or its checks once a job has started, so a busy day of pushes to `memories` still ends in a release.
- **Mac repos in WBS_ROOT** `install.sh` clones `git-aliases`, `agent-skills` and the rest into `WBS_ROOT` when it is set, as `install.ps1` does, so `restore.sh` of `workspace` keeps one copy of each.
- **Release button starts missing Checks** a release from the page also starts Checks on main when its tip has none, as after a docs change. Their end then publishes the build. Checks the release job starts itself never publish, since GitHub fires no `workflow_run` for a run the job's token started.
- **Releases publish on Oracle again** `runner/mise-ci.toml` gives the CI jobs `zstd`. Without it the PC saved release files with gzip, and the publish job on the Oracle runner looked for a zstd entry and stopped on a cache miss.
- **Faster runner install** `runner/cache-actions.ps1` reads the 50 newest logs of each runner in place of all of them, which held an install for over an hour.
- **No missing VS Code extension** the installers drop `oleg-chibikov.open-in-remote-repo`, which no extension store has.
- **fix-stuck-ci** names where LocalCI Stop sits and says the agent may press it on a stale run, while a runner restart stays with the user.
- **Private skills** `install.ps1` and `install.sh` clone agent-skills-private and run its `install.sh` when the GitHub account can read it.
- **Metrics in each card** each app on the Releases tab and each site shows its runs, failed share and usual time over 30 days, each run in Latest runs its usual time with a mark when slower than 9 in 10, the Runners card each machine's failures and wait, and the Trends tab link the failed share of the last 7 days.
- **Trends tab** the status page charts the org's CI for free: runs a day by result, the share that failed, the build time, the wait for a runner, the steps that fail most and each machine, for one repo or all and for 7, 30 or 90 days. The page keeps 90 days of runs in `dashboard
  un-history.json`.
- **Why a release stopped** each errored or cancelled row on the Releases tab says what happened: the error line and the log of the failed step, the run that replaced it, a stop by Local CI, a PC turned off, a full disk or a timeout.
- **Oracle VM by script** `runner/oracle-vm.sh` creates the Oracle VM, retries while Sydney has no free host, and installs the runners once it is up. A fresh VM waits for its first apt updates before the runner install. The VM gets `gh` too.
- **Cause of a GitHub cancel** a run GitHub cancelled for a newer commit now shows that commit as the cause in the cancellation history.

- **Mac setup goes on** an app already in `/Applications`, a failed npm or twg install or a missing `code` command no longer stops `install.sh` before the repos. The last lines list what it skipped.
- **Voice on a Mac** the README says a Mac gets the spoken turn end of agent-skills too.
- **One line for a fresh Mac** the README gives one Terminal line too. `install.sh` puts the mise shims on its own PATH, so agent-skills finds node and adds its hooks, and finds brew on an Intel Mac.
- **One line for a fresh Windows** the README gives one PowerShell line that installs Git when it is missing, clones local-ci and runs the installer, which brings git-aliases and agent-skills with its hooks.
- **GitHub cancels old runs too** Checks and Release of the org repos set `concurrency` with `cancel-in-progress: true`, so a newer push cancels the older run with the page off. The sweep stays for the runs GitHub leaves, such as those of a merged PR.

- **Long lists scroll in their card** the Releases and Sites lists and the cancellation history stop at 60% of the window and scroll. The headline and the tabs stay on top while the page scrolls.

- **Old builds stop during an update** `dashboard\install.ps1` builds the new page beside the running one and stops the old page only for the swap. On 2026-11-11 the page was down for over an hour of building, and stale memories releases held all 8 runners. The update task also starts a page that died.

- **Deploy site** a Sites card on the Releases tab lists each org repo with a site, its last deploy and a button that starts its deploy workflow on `main`. The page finds the workflow in each repo, so no list is kept by hand.

- **Install while jobs run** `runner\install.ps1` keeps the jobs' `C:\ci\_mise\bin\mise.exe` when a job holds it, in place of stopping before the runners get their new settings.

- **gh retries more, and faster** the CI `gh` wrapper also retries a host name that didn't resolve, runs a call that reads a field from stdin (`-F body=@-`) once, and starts each call about half a second sooner.

- **Faster Status tab** the Status tab skips the release workflow lookup that only the Releases tab shows.

- **Next.js 16.4.6** the page moves past the 16.4.5 security release.

- **Scripts in lint** `mise run lint-scripts` holds the one list of scripts that CI and `mise run lint` check, now with `runner/gh` and the pre-push hook. `runner/install.sh` runs on a Mac without `chmod`.

- **Lint before the push** a pre-push hook runs `mise run lint`, so a lint or format error stays on the PC instead of failing Checks on `main`.

- **Release on CI for every app** each app on the Releases tab gets the button, and the hand kept `release-config.ts` is gone. The page takes the workflow whose run published the app's newest release, so a release of the latest `main` starts again even when that commit is already out. Build locally shows for each clone with `scripts/build-apk.sh`.

- **Half installed tools** the job hook removes an npm tool in `C:\ci\_mise` that has no `node_modules` after 15 minutes, so the job installs it again. A full disk left oxfmt that way and failed lumiere-player. `runner/install.ps1` also puts mise in `_mise\bin`, so the first jobs no longer download it at once.

- **gh retries** bash steps on the Windows runners get `runner/gh` first on PATH. It retries a call that never reached GitHub, a TLS handshake timeout or a refused connect, 4 times. Two skyaltar releases stopped on one such timeout.

- **Jobs keep their own mise** the runners install their tools in
  `C:\ci\_mise` from `runner/mise-ci.toml`. A tool a session on the PC held
  or swapped, such as an MCP server, failed CI jobs with "being used by
  another process". Run `runner/install.ps1` again to switch.

- **Quiet clean** a work folder a process holds stays for a later job with
  one plain line, in place of a red `Rename-Item` error in every job log.

- **Reruns keep their release** a rerun on GitHub keeps the run id, and the
  page kept the failed jobs of the first attempt. Checks that passed on the
  rerun then read as failed, and the sweep cancelled the release. The page
  now reads the jobs of the new attempt.

- **Refused cancels wait** a force cancel GitHub refuses waits 20 s, 40 s, up
  to 5 minutes before each try. One run got 2,204 tries in 6 hours and filled
  1.6 MB of `cancel-reasons.jsonl`.

- **CLEAN-CI restarts the runners** `windows\clean-ci.ps1` skips a work folder
  a process holds and starts the runner tasks even when a move fails.

- **Buttons and installs** Stop, Purge and Apply show an error when the page
  server is down. Install deletes its APK from `%TEMP%\local-ci-apk` once adb
  ends.

- **Faster page** a render shows the kept runner read while PowerShell runs
  again, and an unchanged cancel log is parsed once.

- **Screen readers** button names carry their state and their app, step
  results reach a screen reader, the Cloud meters have names, and progress
  bars stop sliding under reduced motion.

- **Release scripts** release notes drop the `Co-Authored-By` line, and
  `next-version.sh` fails without a date.

- **CI** Checks runs shellcheck on `runner/oracle.sh`, the release scripts and
  `ci-status.sh`. Each job stops after 10 minutes, and the type check rejects
  fallthrough, missing returns and silent overrides.

- **fix-stuck-ci skill** the table covers idle runners beside queued runs and
  an org with no runner, and names the log folder of each runner.

- **Runner pnpm store** on Windows each runner's `.env` points pnpm at
  `C:\ci\_pnpm-store` and copies packages, which ends the `EBUSY` failures of
  `expo export` and `pnpm install`.

- **One trash delete per runner** each job start launched one more delete of
  the runner's `_trash-*` folders at idle priority. About 530 piled up, starved,
  and the trash and the low disk stayed. Now one delete per runner runs at a
  time, at below normal priority.

- **Docs match the code** the README, the docs and the specs describe Release
  after Checks, Install Dev, release progress, storage cleanup and the cancel
  reasons the sweep writes. Build cancellation gets its own feature section.

- **Install Dev for every app** the button now shows on each release:
  the app id comes from the tag, such as `lumiere-v*` to
  `com.workbenchsoft.lumiere`. A new app needs no line in local-ci.

- **CI** Release starts on `workflow_run` once Checks pass on `main`, one at a time. It no longer holds a PC runner while it waits, which starved Checks and timed releases out.

- **Releases card in parts** the 430 line card splits into the list, one
  app row, its buttons and its detail line. The page looks the same.

- **SpotTheCam developer install** releases tagged `spotthecam-v*` get the
  Install Dev button again, like the older `speed-camera-map-v*` ones.

- **Cancel reasons** Stop and Purge write each reason once, through the same
  logger the sweep uses. The local APK install is no longer a server action
  the browser can call with any file path.

- **One release at a time** two pushes to main close together no longer
  pick the same version tag. The later release waits for the earlier one.

- **GitHub storage cleanup** the Releases tab can preview and confirm removal
  of completed Actions artifacts across the org and older APK releases in the
  shared releases repository. The newest published APK per app stays; active
  build artifacts, run logs, non-APK releases, drafts and prereleases stay.
  Deletion runs in small batches with progress and error reporting.

- **Local APK installation** build tokens accept UUID digits, so a newly built
  APK can be installed instead of showing an expired-build error.

- **Cancellation evidence in busy repos** active builds retain their matching
  checks and replacement runs beyond the recent-run display limit. A release
  stopped by its publication guard links the failed checks in cancellation history.

- **Build cancellation** only a different commit building in the same repo,
  workflow and branch replaces an active run. Closing a PR keeps its build.
  Failed Checks stop releases of the same commit. Both tabs show saved
  cancellation evidence with links to the causing run, commit and PR.
- **Parallel release builds** Release starts alongside Checks on pushes to
  main. Publication waits for matching Checks. Open PRs hold no release.

- **Manual and local app releases** the Releases tab can dispatch a supported
  app release on CI, build the latest `main` of supported Android apps in a
  temporary clone, and install the local APK over ADB. Published APK installs
  stay available.
- **Releases tab first** the page opens on the Releases tab, with Status one
  click away at `/?tab=status`. Each app shows the state of its release:
  released, building, queued, errored, cancelled, held while a session PR is
  open, or no release yet. A building or queued row says how long the run
  took and how long until the release, from the usual life of its workflow.
  A cancelled row says why: each force cancel writes its reason to
  `dashboard\cancel-reasons.jsonl`, from Stop and Purge or from the sweep.
  An app with no release yet shows from its repo's runs.
- **Clean scripts in step** `AGENTS.md` names what must change in the clean scripts, and a test fails when `runner/install.ps1` moves the work root, the org or the task names without them.
- **Work folder clean** each Windows runner deletes its old repo checkouts in `C:\ci` before a job, and `CLEAN-CI.cmd` empties `C:\ci` by hand. `C:\ci` had grown to about 200 GB.
- **Root folder** the scripts read the workspace root from `WBS_ROOT`, then `DEV_DIR`, then the folder that holds the clone. No script holds a fixed path.

- **Docs** the README names Bitwarden Secrets Manager as the place for secrets, in place of 1Password.
- **GitHub minutes** the router counts every repo in the billing API, Windows x2 and macOS x10, plus the jobs running on GitHub now, and sends jobs to this PC at 1700 of the 2000 free minutes. It counted only the private repos before, so GitHub cancelled Gradle builds at the cap. `GITHUB_FREE` and `GITHUB_MARGIN` replace `GITHUB_BUDGET`.
- **Runner order** jobs build on Blacksmith, then Oracle, then GitHub runners while their free minutes last, then on this PC. A third lane, `CI_WINDOWS_RUNNER`, takes the Windows builds to Blacksmith Windows or `windows-latest` first. The Cloud card shows the GitHub minutes of the private repos, read from the billing API with a stop at 1800 of 2000.

- **CI** Release waits while a PR of an agent session is open, so the last merge of a batch releases them all.
- **Rust cache** the setup installs sccache and sets `RUSTC_WRAPPER` in the global mise env. A second worktree of `property-trends` got 136 of 151 crates from the cache. Run `windows\defender-exclusions.ps1` again to exclude its folder.
- **Demo** the demo releases show Tick-a-Lot as the app spells it.

- **Screenshots** the README shows the status page, the latest runs and the releases. `mise run demo` takes them again.
- **Docs** each heading of `docs/features.md` links its spec, and each feature that had no spec got one.
- **Cloud runners first** CI jobs build on an Oracle Always Free VM and on Blacksmith while their free minutes last, then on this PC. The status page sets the org variables `CI_RUNNER` and `CI_HEAVY_RUNNER` each minute, and a Cloud card shows the routes and the Blacksmith minutes of the month. `runner/oracle.sh` installs the Oracle runner over SSH.
- **Repo variables** the cloud router writes `CI_RUNNER` and `CI_HEAVY_RUNNER` into each private repo. GitHub Free hides org variables from private repos, so jobs read the fallback and built on the PC.
- **Cloud runners first** CI jobs build on an Oracle Always Free VM and on Blacksmith while their free minutes last, then on this PC. The status page sets `CI_RUNNER` and `CI_HEAVY_RUNNER` in each private repo, and a Cloud card shows the routes and the Blacksmith minutes of the month. `runner/oracle.sh` installs the Oracle runner over SSH.
- **Machine column** each run in Latest runs names the machine its jobs built on: This PC, Oracle, Blacksmith or GitHub. A Cloud filter picks the runs with a cloud job, and the live jobs name the machine too.

- **Runner watchdog** a Windows runner that GitHub shows offline while its task runs gets a restart. The update task checks every 5 minutes, and `START.cmd` checks on each double click. On 2026-11-01 all 8 runners sat offline for 12 hours with their tasks Running.
- **Update with local edits** the update task stashes an edited `TODO.md` in the checkout during the move to a new release, where the edit stopped every update before.

- **Markdown** markdownlint-cli2 lints the docs in `mise run lint` and CI.

- **Open source** the repo gets an MIT `LICENSE` and runs its own CI on GitHub runners: Checks on `windows-latest` for pushes and PRs, Release on `ubuntu-latest`. The PC installs each release through the update task within 5 minutes, so Release no longer starts it.

- **Runner priority** the Windows runners stay online while the PC sits at 100% CPU. `Runner.Listener` and `Runner.Worker` start above normal, and their boot task runs at normal priority in place of below normal. Run `runner\install.ps1` again as admin to move existing runners over.

- **Status page start** the `local-ci dashboard` task runs node on Next directly, without mise and pnpm. On a PC at full load `mise x -- pnpm` hung for over 10 minutes, held `dashboard.log` open and made each restart fail.
- **Status page install** a failed build starts the old page again. Before, the page stayed down until the next install worked.

- **Icon** the status page tab and the Startup shortcut show a white loop arrow round a check on a teal to violet gradient. The 10 drafts sit in `design/icons/2026-11-01`.
- **Agent docs** `AGENTS.md` and the `fix-stuck-ci` skill state each rule with MUST, SHOULD or MAY.
- **Status page start** the `local-ci dashboard` task runs at normal priority. At the default low priority, a busy PC kept `next start` from answering for over 19 minutes.
- **Status page install** `dashboard\install.ps1` trusts the repo's `mise.toml` before it builds. An untrusted one failed each install, so the page stayed down and the Start button in Archon showed no page.

- **Architecture decisions** `docs/architecture.md` gets a Decisions section. Each big choice names its reason, its cost and the rivals it beat.

- **Lint and format** the dashboard lints with oxlint and formats with oxfmt, and CI checks both. `mise run lint` runs them with shellcheck and shfmt.

- **Icon** the status page tab and the Startup shortcut show a gold check traced on a green circuit board. The 10 drafts sit in `design/icons/2026-10-31`.
- **Releases tab** the status page gets a Releases tab beside Status. It lists the newest release of each app with its notes, says which app still builds a newer one on `main`, and installs the ticked APKs on the phone over adb one after another.
- **Dashboard** the CI tab of the Workbench launcher shows the status page. `frame-ancestors` lets only the launcher on `http://127.0.0.1:47821` frame it.
- **Claude memory** the review rule names the skill as `%USERPROFILE%\.agents\skills\review\SKILL.md`, a path Windows reads.
- **Start button** the `START.cmd` window shows each installer line as it comes, so a long wait for a runner job shows. A second `runner\install.ps1` run now says one is still going, in place of "Transcription cannot be started".

- **Start button** `START.cmd` installs through the same `windows\update.ps1` as the update task, up to the newest release. It waits while the task installs and adds the task on the first double click.
- **Updates by themselves** the Windows PC installs each new release. Release starts the `local-ci update` task, which moves the checkout to the new tag and rebuilds the status page or the runners when their files changed. Run `dashboard\install.ps1` once to add the task.
- **Dashboard** the Release column shows each run's release again. It matched releases by the date of the tagged commit, which is the same for all of them.
- **Releases** a release built on the PC carries the Sydney date again. Before 11:00 in Sydney it got the day before.
- **Releases** each push to `main` that passes Checks gets a GitHub release such as `v2026.10.30.1`. Its notes list the commits since the release before.
- **Dashboard tooling** TypeScript 7.0.2 and `@types/node` 26.6.5 for the status page. Typecheck, tests and the build pass.

- **Default branch** the repo now uses `main` in place of `master`. CI runs on pushes to `main`.

- **Faster action cache** `runner\cache-actions.ps1` reads the Worker logs
  from each runner's `_diag` folder. It walked all of `~/actions-runner`
  before, which took 203 s of each `runner\install.ps1` run.
- **Faster downloads** `runner\install.ps1` and `runner\cache-actions.ps1`
  turn off the Windows PowerShell progress bar, which made a download about
  10 times slower.
- **Count messages** the Runners card names `runner\install.ps1` with its
  backslash after Apply. It read `runnerinstall.ps1` before.
- **CI** `actions/checkout` is pinned to its v7 commit, since the checks run
  on the PC that keeps an admin token.

- **Heavy lane** the first 2 Windows runners carry the `heavy` label, and
  `runner\install.ps1` fixes the label on GitHub for runners registered
  earlier. Jobs that run Gradle, Cargo or Tauri ask for it, so at most 2 of
  them share the PC. With 8 at once a keeppad release took 50 minutes.
- **Action cache** the runners copy action zips from the shared folder
  `~/actions-runner/_actions-cache`, so "Set up job" no longer downloads
  them on every job. The runner only reads the folder:
  `runner\cache-actions.ps1` fills it through the GitHub API, and
  `runner\install.ps1` runs it.
- **Android SDK** the runners read the SDK from `C:\Android\Sdk`, and
  `runner\install.ps1` copies it there from `%LOCALAPPDATA%` on the first
  run. Claude Desktop redirects `%LOCALAPPDATA%` writes into its own
  folder, so SDK parts installed from a Claude session were invisible to the
  runners, and every Expo release build failed on `minifyReleaseWithR8`.
  The script also points `ANDROID_HOME` in `~/.config/mise/config.toml` at
  the new folder, since `mise-action` exports it over the runner `.env`.
- **Releases** the dashboard links runs of the `memories` repo to the `memories-mobile-v*` and `media-organizer-v*` releases. The repo was renamed, and its apps kept their release names.

- The admin window of `runner\install.ps1` stays open on an error, with the
  line that failed, and each run writes `~/actions-runner/install.log`. It
  closed at once before, so the error was lost.

- **Defender** `windows/defender-exclusions.ps1` holds every Defender exclusion and runs alone. It adds `~/.cargo`, `~/.rustup`, the repos folder and the media-organizer build folder to the list.
- **CI** runs on pushes to main only. PR runs are off, and the workflow says how to turn them back on.
- A `fix-stuck-ci` agent skill lists the runners and the waiting runs across the org. It sits in `.agents/skills`, linked for Claude Code and Copilot.
- `runner/install.ps1` installs the Android SDK parts the apps build with,
  and jobs no longer download SDK parts. Two Release builds at once broke NDK
  27.1 for every runner before.

- Runners check repos out under `C:\ci\<number>`. Expo release builds
  failed on a `.bat` path past 260 characters under `~\actions-runner`.

- The Runners card sets the number of runners on this PC and suggests a
  count from the logical processors and the memory. `runner\install.ps1`
  keeps the count in `~/actions-runner/runner-count` and removes the runners
  above it.

- Purge all clears every run the filter and search match, the older runs
  behind the 5 a repo shows included. It grays each row it purges at once,
  and a single Purge grays its row too.

- Latest runs has a PR column with the PR number of each run, linked to the
  PR and sortable.

- Stop on the status page reads Stopping at once and Stopped when GitHub
  ends the run, disabled the whole time. Stop force cancels now, so the
  runner takes the next release without waiting for `if: always()` steps.

- The status page shows one Running now card at the top in place of the
  Now card and the Running now card, which listed the same jobs.

- The Runners card spans the page and lists its runners in columns. It sat
  in a narrow cell beside empty space before.

- The cancel sweep keeps the first run of a new PR, keeps `workflow_run` and
  `schedule` runs, goes on when one repo's PR list fails, and stays off in
  `pnpm dev`. Each `dashboard.log` line gets a time and a reason.

- The status page answers on localhost only and can't be framed, which
  blocks DNS rebinding and clickjacking of Stop, Purge and Install.

- The status page shows at once from its last GitHub answer while a new one
  loads, and the page and the sweep share one set of calls. GitHub calls and
  the PowerShell read time out, and a failed PowerShell read keeps the last
  runner states for a minute in place of "runners down".

- The idle alert counts only the jobs the idle runner could take, a release
  shows on one run only, and a page that stopped updating says so in red.
  Light mode text, the dark filter chip, button names and sizes meet WCAG
  AA.

- `dashboard\install.ps1` keeps the other lines of `.env.local` and turns
  off Next telemetry. `runner\install.ps1` hides the pasted token.

- CI runs the page checks and lints the installers on each PR, and
  Dependabot proposes updates.

- The runner script turns on long paths for git and, in an admin run, for
  Windows. git clean failed on the deep `.open-next` cache before.

- `START.cmd` pulls the default branch and rebuilds the status page when its
  code changed, so a double click runs the latest version.

- Runner jobs share the machine's pnpm store. Before, each job kept its
  store in `_temp`, lost it at the end and downloaded every package again.

- Latest runs gets a Took column with the length of each run, sortable. A
  click on the time opens the time of each job and step.

- The usual time of a running job comes from the 10 latest finished runs of
  its workflow, in place of the 3 latest successful ones. A cancelled or
  failed job counts as at least the time it ran.

- The status page gets a Running now card above Latest runs, and each
  runner in Runners names its job. The page reads 30 runs per repo, so a
  run that builds under newer queued runs stays in view. ETags keep the page
  under the GitHub rate limit. The headline turns red when a runner of this
  PC sits idle while jobs wait.

- `runner/install.ps1` excludes the runner folders and the pnpm, npm, mise
  and Gradle caches from Defender scans. `RUNNER_DEFENDER_EXCLUSIONS=off`
  skips it.

- The runners of a machine share one tool cache in `~/actions-runner/_tool`.
  Node, Java or Python from a `setup-*` action downloads once for all of
  them. Run `runner/install.ps1` or `runner/install.sh` again to switch.

- The runs table of the status page says Building on this PC, Queued on
  GitHub or Building on another runner, with a hint on hover. A line under
  the heading says a finished run shows only its result.

- The runs table gets a Purge all button. After a confirm, it purges every
  run the filter and search match.

- Each running job on the status page gets a progress bar with its current
  step and the time left, from the 3 latest successful runs of its workflow.

- The status page server force cancels a run once a newer run of its
  workflow and branch shows, or once its PR is merged or closed.

- Long lists on the status page scroll inside their card: the Now columns
  and the Runners list past 420 px, the runs table past 70% of the window,
  with its head row pinned.

- The status page shows one Runners card in place of This PC and Runners of
  workbench-soft. Each runner says where it lives and its state on this PC and
  on GitHub, with a hint when the two disagree.

- The runs table of the status page gets a Release column. It links to the
  release a run published, and Install puts its APK on the phone over adb. A
  failed run names its failed step, and each run links to its branch and PR.

- `START.cmd` in the repo root starts the runners and the status page with a
  double click, then opens the page in the browser.

- The Now card of the status page lists every runner of this PC, idle ones
  too, with the job each one builds.

- The status page gets an icon, in the browser tab and on its Startup
  shortcut.

- The status page gets Stop and Purge buttons on each run and live job. Stop
  cancels the run. Purge force cancels it and deletes it from GitHub with its
  logs and artifacts.

- Both installs put Python 3.15 in through mise. On Windows `python3` now runs
  it in place of the Store stub, in a terminal and in runner jobs.

- The status page puts the jobs that build on this PC first and lists the jobs
  that wait on GitHub for a runner. The runs table gets icons, filter chips, a
  search box and sorting. The page opens in the browser after the install
  build and at each logon.

- The runner scripts install `RUNNER_COUNT` runners per machine, 4 on Windows
  and 1 on a Mac, so the PC builds several jobs at once. The status page shows
  a row per runner.
