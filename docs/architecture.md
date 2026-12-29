# Architecture

local-ci is a set of scripts and one local web page. Each script runs on the
machine it sets up, and it talks to package managers and GitHub. The page in
`dashboard/` shows the runner and the latest runs.

## Modules

- **Machine setup** `install.sh` sets up a Mac with Homebrew, mise, Oh My Zsh
  and the repos. `install.ps1` sets up Windows with winget, mise and the repos.
- **Runner setup** `runner/install.sh` registers a Mac as a GitHub Actions
  runner, and `runner/install.ps1` does the same for a Windows PC. On
  Windows it keeps the count in `~/actions-runner/runner-count`, removes the
  runners above it and registers the count task the status page starts.
- **Boot task** `windows/boot-task.ps1` holds the admin check and the
  scheduled task that both Windows boot scripts use. The page task and the
  runner tasks run at normal priority.
- **Start button** `START.cmd` runs `windows/start.ps1`. The script takes
  the install lock, runs `windows/update.ps1 -FromStart`, adds the update task
  when it is missing, starts the runner and page tasks that aren't running,
  then opens the page.
- **Watchdog** `windows/runner-watchdog.ps1` asks GitHub which runners are
  offline. A runner task that runs, started over 10 minutes ago and whose
  runner is offline gets stopped, its listener ended and the task started
  again. The update task runs it ahead of the install lock, and `START.cmd`
  runs it in its admin window.
- **Install lock** `Enter-InstallLock` in `windows/boot-task.ps1` holds
  `~/.local-ci/install.lock` open. The update task skips its turn while
  `START.cmd` holds it, and `START.cmd` waits while the task holds it.
- **Status page** `dashboard/` is a Next.js app. `dashboard/install.ps1`
  builds it and starts it at boot. The build goes to `.next-a` or `.next-b`,
  the folder the running page doesn't serve, and `start.cmd` names the folder
  in `NEXT_DIST_DIR`. The page stops only for the swap, so the sweep of
  replaced runs keeps going through a build.
- **Apps and sites** Archon, the launcher in `workspace`, builds,
  installs and releases the apps and deploys the sites. The status page only
  points there.
- **Updates** `windows/update.ps1` moves the checkout to the newest release
  tag. It runs `dashboard/install.ps1` when `dashboard/` moved past
  `dashboard/.built-commit`, and `runner/install.ps1` when the runner files
  moved past `~/.local-ci/runner-commit`. The `local-ci update` task runs it
  every 5 minutes and at logon. It also starts the page task when no process
  listens on the page's port.
- **Data files** `mcp-config.json` and `claude/MEMORY.md`, copied into the
  home folder when missing.

```mermaid
flowchart LR
  sh[install.sh] --> brew[Homebrew]
  ps[install.ps1] --> winget[winget]
  sh & ps --> mise[mise: node, pnpm, yarn]
  sh & ps --> gh[gh: login, clone repos]
  gh --> repos[git-aliases, agent-skills, agent-skills-private, gh-review-notify on Mac]
  sh --> rsh[runner/install.sh]
  ps --> rps[runner/install.ps1]
  rps & dps[dashboard/install.ps1] --> boot[windows/boot-task.ps1]
  upd[windows/update.ps1] --> dps & rps
  rsh & rps --> gha[GitHub: workbench-soft runners]
```

## Outside services

| Service                              | Used for                                                                                                                                                                                     |
| ------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Homebrew, winget                     | tools and apps                                                                                                                                                                               |
| npm through mise                     | the Copilot CLI and agent-browser                                                                                                                                                            |
| GitHub API                           | the clones, the runner release and its registration token, the runners and runs on the status page and storage cleanup, the variables `CI_RUNNER`, `CI_HEAVY_RUNNER` and `CI_WINDOWS_RUNNER` |
| Blacksmith                           | cloud runners for the org, 3000 free 2 vCPU minutes a month                                                                                                                                  |
| Oracle Cloud                         | an Always Free ARM VM that runs `oracle` runners                                                                                                                                             |
| `github.com/actions/runner` releases | the runner download and its SHA256                                                                                                                                                           |

## How a runner gets a job

```mermaid
sequenceDiagram
  participant S as runner/install
  participant G as GitHub
  participant R as runner on the machine
  S->>G: latest release and SHA256
  S->>G: registration token (or the person pastes one)
  S->>R: config with labels for each of RUNNER_COUNT runners, heavy on the first RUNNER_HEAVY_COUNT
  S->>G: fix the heavy label of a runner registered earlier
  S->>R: launchd or a boot task per runner
  R->>G: long poll for jobs
  G-->>R: a job whose runs-on matches the labels
```

## How a job picks its machine

```mermaid
sequenceDiagram
  participant R as cloud router, each minute
  participant G as GitHub
  participant W as workflow job
  R->>G: org runners: is an oracle runner online?
  R->>G: read LOCALCI_CLOUD_PROVIDERS, fail closed on errors
  R->>G: if enabled, is the Blacksmith installation active?
  R->>G: finished runs of the month and their jobs
  R->>R: Blacksmith minutes, kept in cloud-usage.json
  R->>G: billing usage: GitHub minutes of every repo, plus the running GitHub jobs
  R->>G: set CI_RUNNER, CI_HEAVY_RUNNER and CI_WINDOWS_RUNNER in each private repo when they change
  W->>G: runs-on reads the variable, with the PC labels as fallback
  G-->>W: an enabled provider, GitHub or a PC runner takes the job
  R->>G: a job queued on Blacksmith 5 min: cancel, then rerun on the next runner
```

## How the page changes the runner count

```mermaid
sequenceDiagram
  participant P as status page
  participant F as runner-count file
  participant T as count task
  participant S as runner/install.ps1
  participant G as GitHub
  P->>F: write the new count
  P->>T: Start-ScheduledTask
  T->>S: run as admin on the desktop
  S->>F: read the count
  S->>G: register the missing runners
  S->>G: remove the runners above the count, after their jobs
```

## How the status page gets its data

The server renders the page for each request.

The failed-check release matcher reuses its newest-attempt index for exact
repo, workflow, branch and commit lookups. This removes the repeated linear
scan of failed checks while retaining the same cancellation decisions.

- **Host check** `proxy.ts` answers 421 to a request whose Host isn't
  `localhost`, `127.0.0.1` or `[::1]`, so a rebound site name can't reach the
  server actions. `next.config.ts` forbids framing.
- **Runner count** `status/this-pc.ts` reads `runner-count`, the logical
  processors and the memory. `status/runner-count.ts` turns them into the
  recommended count. The Apply button calls `status/runner-count-action.ts`,
  which writes `runner-count` and starts the task
  `GitHub Actions runner count (<org>)`. That task runs `runner/install.ps1`
  as admin in the session of the logged on person.
- **This PC** `status/this-pc.ts` finds each runner folder of the org. For
  each it reads the boot task and which `_diag` logs a live process holds open.
  One PowerShell call reads them all, gives up after 15 s and keeps its
  answer for 5 s. Up to 30 s the page shows that answer at once while one new
  call runs behind it. A failed call keeps the last answer for up to a minute.
- **GitHub** `status/org-status.ts` calls the API with the token from
  `.env.local`, and each call gives up after 20 s. It keeps the answer in
  memory for 20 seconds, and requests that arrive during a load wait for that
  load. An older answer, up to 2 minutes, still serves at once while one new
  load runs. The caches sit on `globalThis`, since Next bundles the module
  once for the page and once for the sweep. Each repo call reads 30 runs.
  The page keeps the latest 5 and every unfinished one, so a run that builds
  under a pile of newer queued runs stays on the page. For each unfinished
  run it also reads the jobs, with the runner that took each one. The jobs of
  a queued run stay in memory while its `updated_at` holds, for up to 60 s.
- **Release evidence** `status/run-selection.ts` also keeps the latest failed
  pipeline and each main trigger's latest run. `status/job-data.ts` records
  successful publication steps. `status/release-evidence.ts` requires that
  evidence and the failed revision before a callback resolves a failure.
  The exact LocalCI step `Recheck Checks and publish the release` is an
  accepted publication step; checks-only and skipped steps remain excluded.
  `status/run-target.ts` reads its SHA-bearing title: GitHub's raw callback
  head can already point at a newer main commit. Unknown targets stay
  unproven. Cancelled callbacks still stop the automatic retry policy.
  The API, caches, job timing and verdict policies have separate modules;
  `status/org-status.ts` keeps their existing public interface.
- **Rate limit** each GET sends back the ETag of its last answer. GitHub
  answers 304 when the data is the same, and a 304 costs no part of the 5000
  calls an hour.
- **Place** `status/placement.ts` puts each job on this PC, on another runner
  or in the GitHub queue. A job is local when its runner name matches the
  `agentName` in a runner folder's `.runner` file. `idleWhileQueued` finds
  runners of this PC that sit idle while a job with their labels waits over a
  minute.
- **Progress** for a workflow with a running job, `status/org-status.ts`
  reads the jobs of its 10 latest finished runs and keeps them in memory.
  `status/progress.ts` takes their Kaplan-Meier median, with cancelled and
  failed jobs as lower bounds, and turns it and the job's steps into the bar
  and the time left.
- **Runners** `status/runners.ts` joins the runner folders of this PC with
  the org runners on GitHub by name, and adds a hint where the two disagree.
- **Headline** `status/headline.ts` turns all that into the headline and the
  dot colors. `status/verdict.ts` turns the same data into the verdict, the
  problems of Needs a hand with their fixes, and the four numbers. The cards in `cards/` draw the rest. The runs table filters and
  sorts in the browser.
- **Open at logon** the boot task runs without a desktop. A shortcut in the
  Startup folder runs `dashboard/open.ps1`, which waits for the port and opens
  the page.
- **Stop and Purge** the buttons call server actions in
  `status/run-actions.ts`. Stop posts to `/actions/runs/{id}/force-cancel`,
  then the button asks `runFinished` every 2 seconds until the run is
  completed. Purge
  runs `status/purge.ts`: it posts to `force-cancel`, polls the run until it
  is completed, then sends `DELETE` on the run. Purge all sends the run ids
  the table matches, and `purgeRuns` purges them 5 at a time. The page holds
  5 runs per repo, so the button then reloads the page and purges the older
  runs that show, round after round, until none match. Each action drops the
  cache.
- **Old runs die** `instrumentation.ts` starts
  `status/cancel-superseded.ts` with the production server only. On startup and every 10
  seconds it reads runs through the shared cache. `status/superseded.ts`
  refreshes branch heads within 20 seconds when quota permits and compares
  current commit identities across workflows of one repo, source
  branch and head repository. A newer push cancels stale Checks, Release,
  scheduled and manually started jobs; a late workflow_run callback for an
  older SHA cannot cancel the newest build.
  PR closure alone cancels no run. Failed Checks or a failed Checks job stop
  active release workflows of the same repo, branch and SHA. The JSONL log
  saves requests before cancellation and then saves the result. A cancel
  GitHub refuses waits twice as long before each try, up to 5 minutes. Both tabs
  link the causing run, commit and PR from a shared history component.
- **Releases** the app repos are private, so their release workflows publish
  to the public `workbench-soft/workbench-soft.github.io` with the tag
  `<repo>-v<version>`. `status/releases.ts` gives each release to the run of
  its repo that ran while GitHub created it and ended nearest to it.
  `RELEASES_REPO` picks another repo. The call asks for
  `application/vnd.github.full+json`, so each release comes with its notes
  as cleaned HTML in `body_html`.
- **Builds** at `/` uses `status/board.ts` to group individual jobs. Local
  runner names include the temporary Archon listener. Missing assignments
  have a separate section. Pull requests, cloud controls, diagnostics and
  housekeeping expand in place. Trends links to `/?tab=trends`.
- **Release priority** accepts same-origin localhost requests. The server
  verifies the selected run against the dashboard, then loads the installed
  Archon worker from the workspace. Archon checks the private repository,
  latest main revision, run ID and Windows labels before registration.
  The process holds one selection for up to two hours. A dashboard restart
  clears it. Archon shares the extra runner slot with the Apps page.
  The watcher retries memory and slot contention after eight seconds and
  checks for the next stage after twenty seconds. GitHub assigns work
  by repository and labels. A matching job can take the slot first.
- **Cancel reasons** `status/cancel-log.ts` appends each force cancel to
  `dashboard/cancel-reasons.jsonl`: repo, run id, the words and the time.
  The sweep writes `A newer commit started the same build` or
  `Checks failed for this commit`, with the causing run, commit and PR. Stop
  and Purge write theirs, and the card reads the file back on each render.
  The append-only file keeps earlier evidence across restarts. `CANCEL_REASONS_FILE` in `.env.local`
  picks another file.
- **Storage cleanup** `status/storage-cleanup-actions.ts` lists every artifact
  and APK release first, keeps a preview plan, then deletes in small batches
  after the confirm. `status/storage-cleanup.ts` keeps the newest APK
  release of each app.
- **Failed step** the page reads the jobs of failed runs too, with their steps.
- **Run times** the Took column is `updated_at` minus `run_started_at` for
  a finished run, from `status/durations.ts`. A click on it calls the
  `runTimings` server action, which reads the jobs of that run with the start
  and end of each step. The call shares the ETag of the jobs call, so an
  unchanged run costs no rate limit.
- **PR and branch** `pull_requests` of a run gives its PR links. The branch
  links to `/tree/<branch>`. `status/org-pull-requests.ts` loads the signed-in
  account's open PRs only for viewer requests (never the cancellation sweep),
  caches the PR list for 20 seconds and the login for five minutes. Missing PR
  permission is shown as an error, not as an empty success.
- **Repo errors** a repo whose runs call fails drops out of the list, and the
  other repos still show.

```mermaid
sequenceDiagram
  participant B as browser
  participant N as next start (dashboard)
  participant W as Windows
  participant G as GitHub API
  B->>N: GET / every 15 s
  N->>W: Get-ScheduledTask, the open _diag logs of each runner
  N->>G: org runners, org repos, 30 runs per repo with ETags, jobs of unfinished and failed runs, releases
  N-->>B: HTML with the headline, cards and runs
  B->>N: Stop or Purge, a server action
  N->>G: cancel, or force-cancel, poll, DELETE
  N-->>B: the result and a fresh page
  B->>N: a click on Took, a server action
  N->>G: the jobs of the run, with step times
  N-->>B: each job and step with its time
```

## How the Trends tab gets its data

- **History** `status/run-history-runs.ts` reads the finished runs of each org
  repo a week at a time, then the jobs of up to 120 recent runs. The built
  server does it at start and every 10 minutes, from `instrumentation.ts`.
- **Refresh** `status/run-history.ts` owns the shared refresh state and persistence. `status/run-history-jobs.ts` enriches runs with job details.
- **File** `status/run-history-file.ts` keeps 90 days in
  `dashboard/run-history.json`. `RUN_HISTORY_FILE` picks another file.
  `status/run-history-record.ts` validates saved records before use. A damaged
  file clears the backfill marker so the next refresh rebuilds the history.
- **Numbers** `status/trends.ts` turns the runs into days, tiles and tables.
- **Charts** `cards/trends/` draws them as SVG on the server.

```mermaid
flowchart LR
  T[instrumentation.ts every 10 min] --> H[status/run-history.ts]
  H -->|runs a week at a time, jobs| G[(GitHub API)]
  H --> F[(run-history.json)]
  P[Trends tab request] --> R[readRunHistory]
  R --> F
  R --> N[status/trends.ts]
  N --> C[cards/trends SVG]
```

## Decisions

### CI host: self-hosted runners on the PC and the Mac

- **Picked** each machine registers as GitHub Actions runners for the
  `workbench-soft` org. Private repos run on `[self-hosted, local]`.
- **Why** the org repos are private, and jobs on these runners cost 0
  minutes. The org rule puts every private repo on this runner.
- **Trade-off** CI stops when the PC is off or loses the network. A job can
  get lost on a network drop, as `TODO.md` notes.
- **Rejected**
  - **GitHub hosted runners** a private repo pays for each minute past the
    free quota.
  - **Public repos** the repos moved to the org to become private.
- **This repo** it is public, so its own Checks and Release run on GitHub runners. A fork PR on the PC runner would run its code on the PC.
- **Cost to undo** high. The `runs-on` line of every workflow in every org
  repo changes.

### Cloud first: repo variables set by the page server

- **Picked** each job reads `runs-on` from a repo variable, and the status
  page server sets the variables in each private repo: enabled Blacksmith,
  enabled Oracle, GitHub runners within their free allowance, then this PC.
  The organization variable `LOCALCI_CLOUD_PROVIDERS` stores the two controls;
  Blacksmith defaults off and Oracle on. A failed read pauses both providers.
  It writes them when the route changes, and checks every repo each 30
  minutes.
- **Why** builds load the PC the person works on. The variables cost no job,
  no minute and no change per repo when the route moves.
- **Trade-off** the count of Blacksmith minutes lags until a run finishes,
  so the stop sits at 2700 of 3000. The router runs only while the PC is on,
  and the variables then keep their last value. Provider-side suspension is
  still necessary to guarantee an external account cannot start paid work.
- **Rejected**
  - **A route job in each workflow** each run would wait for an extra job,
    and a GitHub runner for it costs minutes.
  - **Blacksmith alone** it bills past 3000 minutes, with no hard stop.
  - **Oracle first** it has no minute limit, but it is one ARM VM. Blacksmith
    runs jobs side by side, so the person picked it first.
  - **Vercel CI** paid on Pro only, and it runs Turborepo tasks only.
  - **Org variables** GitHub Free hides them from private repos, so a job
    read the fallback labels and built on the PC.
  - **Public repos** unlimited GitHub minutes, but the repos moved to the
    org to become private.
- **Cost to undo** low. Unset the variables, and every job falls back to
  the PC labels.

### Runner start: a scheduled task as the person, not a service

- **Picked** each Windows runner starts from a boot task under the person's
  account. A Mac runner runs as a launchd service.
- **Why** a Windows service runs as NETWORK SERVICE. It lacks the person's
  mise, gh login and `~/.gitconfig`, which the jobs need.
- **Trade-off** Windows hides the runner's process path from the page. The
  page tells a live runner by the `_diag` logs it holds open.
- **Rejected**
  - **Windows service from `svc.cmd`** the wrong account, as above.
  - **Start by hand at logon** a reboot leaves the runners down.
- **Cost to undo** medium. `runner/install.ps1`, `windows/boot-task.ps1`
  and the This PC probe in `status/this-pc.ts` change.

### Several runners per PC, with a heavy lane

- **Picked** `RUNNER_COUNT` runners on one PC, 4 by default. The first 2
  carry the extra label `heavy`, and Gradle, Cargo and Tauri jobs ask for it.
- **Why** a runner takes one job at a time. With one runner, jobs waited in
  the queue while 16 cores sat free.
- **Trade-off** a heavy job waits for the PC, since the Mac runner has no
  `heavy` label. Light jobs also fill the heavy runners.
- **Rejected**
  - **One runner** jobs queue behind each other.
  - **Equal runners** 8 Gradle builds at once crawled. The keeppad release
    took 50 minutes, where a build alone takes 10.
- **Cost to undo** medium. The heavy jobs of each app repo name the label.
- **Priority** the job-start hook asks GitHub for the labels of its job, one
  call per job on a heavy runner. A heavy job gets its `Runner.Worker` set to
  below normal, which each step inherits. Light jobs stay at normal on every
  runner, so a browser test keeps its CPU beside 3 Android builds.

### Setup scripts: PowerShell on Windows, POSIX sh on the Mac

- **Picked** `install.ps1` and `runner/install.ps1` for Windows.
  `install.sh` and `runner/install.sh` for the Mac.
- **Parts** `runner/install.ps1` runs the steps in order. The parts it loads sit
  in `runner/setup/`: `runner-*.ps1` and `ci-tools*.ps1`.
- **Shared tools** `ci-tools-lock.ps1` takes the lock that the setup action of
  `workbench-soft/ci` takes, so one process at a time changes the tool folder.
- **Why** an installer runs before Node exists on the machine. The org rule
  writes installers in POSIX sh. On Windows, winget, scheduled tasks and the
  Defender exclusions come through PowerShell.
- **Trade-off** each step exists twice, and the two scripts can drift.
- **Rejected**
  - **TypeScript run by Node** the org script default, but Node arrives only
    through mise, which the installer sets up.
  - **sh in Git Bash on Windows** scheduled tasks and Defender need
    PowerShell calls anyway.
- **Cost to undo** medium. Every installer gets rewritten.

### Status page: Next.js, rendered on the server

- **Picked** `dashboard/` is a Next.js app on `localhost:4280`. Server
  actions run PowerShell and the GitHub calls.
- **Why** the page needs a process on the PC that keeps the GitHub token,
  and reads the runner folders. A server render and server
  actions give that in one app. No source records why Next.js won.
- **Trade-off** the org stack names Vite for the web, so this app is off the
  list. Each update rebuilds it, and a Node process runs from boot.
- **Rejected**
  - **Vite page with its own API server** two processes to build and start
    for the same job.
  - **GitHub's Actions page** it shows one repo at a time, without this PC's
    runner folders.
- **Cost to undo** medium. The page and `dashboard/install.ps1` change. The
  runner scripts stay.

### Updates: move the checkout to the newest release tag

- **Picked** the `local-ci update` task runs `windows/update.ps1` every 5
  minutes, at logon and after each Release. It fast forwards to the newest
  tag and reruns only the installers whose files moved.
- **Why** each merge needed a `git pull` and an `install.ps1` run by hand,
  and `TODO.md` filled up with those steps.
- **Trade-off** a change waits for a green Checks and a release before the
  PC runs it.
- **Rejected**
  - **`START.cmd` pulls `main`** a double click during an update ran two
    builds in one folder. It could start a runner that `runner\install.ps1`
    was still setting up.
  - **Pull and install by hand** the steps piled up in `TODO.md`.
- **Cost to undo** low. `windows/update.ps1` and its task.

### CI charts: drawn by the page from its own history

- **Picked** the status page keeps 90 days of runs in a JSON file and draws
  the charts itself, as SVG on the server.
- **Why** the charts had to be free. The page already holds the token and a
  server that runs from boot.
- **Trade-off** the history covers this PC's page only, and the charts are
  plain: a hover shows the day, with no zoom.
- **Rejected**
  - **Grafana Cloud free tier** an account, a push of the data from the PC
    and a second place to look.
  - **Grafana and Prometheus on the PC** two more services to install, start
    at boot and update.
  - **A chart library** the charts are bars and lines over 7 to 90 days, which
    SVG draws in a few lines with no script in the browser.
- **Cost to undo** low. `status/run-history*.ts`, `status/trends.ts` and
  `cards/trends/`.

### GitHub data: polling with ETags and a shared cache

- **Picked** the server reads the API with `If-None-Match` and keeps each
  answer in memory for 20 seconds. Several tabs and the sweep share one load.
- **Why** the page ran out of its 5000 calls an hour on 2026-10-29 and
  showed no runs until the reset. A 304 costs no part of the limit.
- **Trade-off** the page lags GitHub by up to 20 seconds.
- **Rejected**
  - **A call per request** each tab and each refresh spent the limit.
  - **Webhooks** GitHub would need a public address that reaches the PC.
- **Cost to undo** low. `status/org-status.ts`.

### Old runs: GitHub cancels them, the page server sweeps the rest

- **Picked** two layers stop a run that a newer commit replaced.
  - **GitHub** Checks and each Release that builds on a push set `concurrency`
    with `cancel-in-progress: true`. The group is the workflow name with the
    PR number or the branch, so a newer push cancels the older run at once.
  - **Sweep** `status/cancel-superseded.ts` force cancels a run that a newer
    commit replaced. On `main` `status/default-branch-replacements.ts` needs a
    newer run of the same workflow, so a path-filtered gate finishes. On PR
    and feature branches a newer commit replaces each workflow. A Shuttrix
    release or checks run of `memories` that has a started job ends instead,
    since its 40 minute build never finished on a day of many pushes.
- **Why** the queue filled with runs of replaced commits and merged PRs.
  They took runners to build code already replaced. On 2026-11-11 the page
  was down for an hour and old `memories` releases held all 8 runners, so
  the cancel now also sits in the workflows and works with the PC off.
- **Trade-off**
  - **GitHub** each repo holds the block, from the `repo-ci` templates. GitHub
    writes no line to `cancel-reasons.jsonl`. The sweep adds it for a run
    that ended as cancelled within 5 minutes after a newer commit started
    the same build. `status/completed-cancel-matches.ts` selects the newest
    eligible run inside that window, excluding later starts and same-SHA
    retries. A run by hand on `main` also cancels the push run of the
    same commit. A workflow with its own group, and the runs of a merged PR,
    stay for the sweep.
  - **Sweep** a run dies up to 30 seconds late, and only while the page
    server runs. Runs with unknown commit identities stay. Repeating the same
    commit keeps the running build.
  - **Publication** the dashboard cancels superseded source revisions.
    Production workflows own their release prerequisites and Checks report independently.
- **Kept apart** a Release run from `workflow_run` takes its run id as the
  group. It publishes one commit, and a newer push leaves it alone. A workflow
  that uploads or deploys in the run of the push keeps
  `cancel-in-progress: false`, such as `android.yml` of farnear.
- **Rejected**
  - **`concurrency` alone** it leaves the runs of merged PRs and the repos
    without the block.
  - **The sweep alone** the hour of 2026-11-11 above.
- **Cost to undo** low. Set `CANCEL_SUPERSEDED=off` in `.env.local`, or drop
  the block from the templates.

### Release of this repository

Main pushes and manual runs publish notes for the current source. LocalCI
Checks and AutoHeal report quality results independently. The Windows updater
deploys the tagged release to the status page.

### Runner speed fixes on Windows

- **Picked** a shared action cache, a shared Android SDK and short work
  folders under `C:\ci\<number>`.
- **Why** each one fixes a failure the runners hit:
  - **Action cache** "Set up job" took 1 to 3 minutes per job.
    `api.github.com` zipballs download at 650 KB/s against 10 KB/s from
    `codeload.github.com`.
  - **SDK installed once** two Gradle runs that downloaded into one SDK left
    NDK 27.1 broken. Jobs get `sdkDownload=false`.
  - **Short paths** Windows can't start a `.bat` past 260 characters, and
    Expo's CMake writes one deep inside `node_modules`.
- **Trade-off** a new action or SDK part needs a rerun of
  `runner\install.ps1`.
- **Rejected**
  - **Per job downloads** the slow "Set up job" and the broken SDK above.
- **Cost to undo** low. `runner/install.ps1` and `runner/cache-actions.ps1`.

### Blacksmith accounting boundary

`dashboard/status/blacksmith-accounting.ts` holds the pure job weights, UTC
month and look-back calculation. `blacksmith-usage.ts` owns GitHub reads and
the JSON ledger, and re-exports the existing calculation helpers. The split
lets tests exercise billing rules without network or disk access. Keeping all
logic in the usage module would couple billing tests to its I/O dependencies.
The trade-off is one extra internal module and unchanged public imports.

## Design snapshot

`dashboard/design/vendor/wbs/` holds a read-only copy of the shared design tokens, guide
and component catalog. The Next.js layout loads `tokens.css` in its own low-priority CSS layer.
`mise run design-check` verifies the copy offline and refuses a new raw color.
The current product colors stay in `dashboard/design/raw-values.json` as a baseline.
Plan and progress: [DF02-LOCALCI-01](https://github.com/workbench-soft/agent-skills-private/blob/main/specs/design-distribution.md#df02-wave2--remaining-app-repositories).
