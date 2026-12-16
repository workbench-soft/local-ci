# Build cancellation

## One-pager

- **Problem** a build can stop without a replacement or a useful reason.
- **Fix** on `main` replace a build only when a different commit starts the same workflow, so a path-filtered gate finishes. On PR and feature branches a newer commit stops each workflow of the older one.
- **Checks** report independently of publication. The sweep stops superseded source revisions.
- **History** save each cancellation request, its result and the causing run, commit and PR before stopping a build.
- **GitHub first** Checks and Release set `concurrency`, so GitHub cancels the older run when a newer push starts, with the PC off too. The sweep stops the runs GitHub leaves.
- **Stays up** the sweep runs inside the status page, so an update builds the new page beside the running one and swaps them in seconds.
- **Limits** external cancellations without evidence remain unattributed.

## Behaviour

On `main` and `master` a newer run replaces an active run only within the same
repo, workflow and branch, and only when the commits differ. A workflow the
newer commit doesn't start, such as a path-filtered gate, keeps running to the
end. On PR and feature branches a newer commit stops each workflow of the
older one. A run by hand gets replaced only by a
newer run by hand, since it may be the nightly Play bundle. Identified PRs keep separate scopes
so forks with the same branch name cannot stop each other. Closing a PR alone stops no build.
A run with no commit id keeps building. Manual reruns of the same commit
are not replacements. Other products and build types keep running.

A failed or pending Checks run does not stop an active release. Release
workflows decide whether their production build and publication prerequisites
succeeded. The sweep still cancels stale releases on newer source revisions.

A cancel GitHub refuses waits before its next try: 20 s, 40 s, 80 s and so on
up to 5 minutes. The wait ends when the run finishes or the server restarts.

A run that waits for a runner is active too, so a newer run stops it in the
queue. A `workflow_run` run can arrive late with an older commit under a newer
run id. On `main` it takes the order of the newest push or dispatch of its
commit, so it replaces only an older callback of its own workflow. Off `main`
it replaces no build.

## GitHub cancels first

Checks and each Release that builds on a push set a workflow `concurrency`
with `cancel-in-progress: true`, from the `repo-ci` templates.

- **Group** the workflow name with the PR number or the branch. Release,
  Shuttrix release and Desktop release of `memories` have 3 groups.
- **`workflow_run`** such a Release run takes its run id as the group. It
  publishes its commit, and a newer push leaves it alone.
- **Left alone** a workflow that uploads or deploys in the run of the push
  keeps `cancel-in-progress: false`.
- **Log line** the sweep finds a run that ended as cancelled within 5 minutes
  after a newer commit started the same build. It writes the newer run as
  the cause, so the row says why. A run a person cancelled in that window
  gets the same line.
- **Sweep** it stops superseded runs that GitHub leaves active.

## The sweep stays up

The sweep starts immediately and runs every 10 s inside the production status page. While the page
is down, only GitHub cancels a run. It reads branch heads at the page's pace: every 20 s while a tab
watches, every 60 s with none, every 2 minutes on a low quota.

### 2026-12-08 Idle sweep at the page's pace

- **Why** the 20 s reload with no tab open used a share of the hourly GitHub quota that the
  2026-12-08 restore ran out of. Each reload pays for the jobs of every running build.
- **Change** the sweep keeps skipping a stale status, but takes the page's pace. GitHub's own
  concurrency still stops an older run of the same workflow at once.

- **Update** `dashboard\install.ps1` builds the new page into its own folder,
  `.next-a` or `.next-b`, while the old page serves and sweeps. It stops the
  old page only once the build is done, then starts the new one.
- **Failed build** the old page keeps running.
- **Dead page** `windows\update.ps1` starts the page task when no process
  listens on the page's port. The task runs it every 5 minutes.

## Cancellation history

The JSONL cancellation log stores the reason, causing run ID and URL,
commit SHA, branch and any PR links. Each request is durable before the
GitHub call. Accepted and failed requests receive separate result records.
Logging failures prevent automatic cancellation. A later request can recover
after a temporary logging error. Status and Releases show linked evidence.
The first accepted cancellation remains the cause; later retries cannot overwrite it.
Manual stops record that the page requested them. External cancellations
without evidence show an unknown cause rather than an invented cause.
Previously recorded Checks-related cancellations remain in the history. Busy repos retain check results and replacements for
their active commits even past the displayed recent-run limit.

## Changes

### 2026-12-17 Independent release cancellation

REL01 and REL02 follow the [workspace rollout](https://github.com/workbench-soft/workspace/blob/main/specs/release-check-independence.md).
LocalCI stops cancelling releases because a quality check fails on the same
commit. Newer source revisions and manual cancellation keep their existing
behavior. Verification covers matching failed Checks and stale releases.

### 2026-11-05 scope cancellation and record its cause

- **Changes** cancellation selection, commit metadata, durable history and linked reasons on both dashboard tabs.
- **Steps** spec, selection and log tests, server actions, dashboard and docs, workflow rollout.
- **Docs** README, architecture, features, user flows and changelog.

### 2026-11-10 a refused cancel backs off

- **Problem** on 2026-11-09 GitHub answered 409 to the cancel of one run for 6 h 22 min. The sweep tried every 10 s: 2204 calls, 4408 log lines, 1.6 MB of the 2 MB log.
- **Changes** `status/superseded.ts` holds the wait per run, and `status/cancel-superseded.ts` skips a run until its wait is over. The same 6 hours now take 80 tries.
- **Docs** architecture and features.

### 2026-11-12 the sweep stays up while the page updates

- **Problem** on 2026-11-11 at 13:39 UTC `dashboard\install.ps1` stopped the page, then built the new one. All 8 runners were busy, so the build took over an hour. In that hour no run got cancelled: 3 memories releases of commit `274768b` and 2 of `8f8f591` held runners while newer commits waited, and Farnear Checks sat in the queue for 20 minutes. `update.log` shows the stop at 00:39:40 local time, and `cancel-reasons.jsonl` has no line after 13:36:05 UTC.
- **Not the rules** `replacementRuns` picks each of those runs as replaced by the newer `push` run of its workflow. GitHub got no cancel request, so no 409 was in play.
- **Changes** `dashboard/next.config.ts` reads the build folder from `NEXT_DIST_DIR`. `dashboard/install.ps1` builds into the folder the running page doesn't use, writes it to `start.cmd`, and stops the old page after the build. `windows/update.ps1` starts the page task when the port is silent.
- **Test** `dashboard/status/install-order.test.ts` fails when the install script stops the page ahead of the build.
- **Docs** README, architecture, features and changelog.

### 2026-11-12 GitHub cancels the older run too

- **Problem** the fix above keeps the sweep up through an update, but the sweep still needs the PC. The owner wants the cancel in the CI logic.
- **Changes** the `repo-ci` templates of `agent-skills-private` set `concurrency` with `cancel-in-progress: true` in Checks and in the Release that builds on a push. `farnear`, `memories` and the other org repos take the block. `checks.yml` of this repo takes it too. The sweep code stays as it is.
- **Test** on 2026-11-11 at 15:07:20 UTC a second push to `farnear` followed the first. GitHub cancelled Release run 43044782163 of the first commit at 15:07:24, and `cancel-reasons.jsonl` has no line for it. Checks run 43044782120 got both: GitHub held the new run as pending, and the sweep sent its own cancel at 15:07:39.
- **Docs** architecture, features, README and changelog.

### 2026-11-12 a run GitHub cancelled gets its cause

- **Problem** a run GitHub cancels through `concurrency` had no line in `cancel-reasons.jsonl`, so its row showed an unknown cause.
- **Changes** `status/superseded.ts` gets `cancelledByGitHub`: a run that ended as cancelled up to 5 minutes after a newer commit started the same repo, workflow and branch. `status/cancel-superseded.ts` writes one `accepted` line for each such run without a line, with the newer run as the cause. It sends no request to GitHub.
- **Test** `status/superseded.test.ts` covers the match, the 5 minute window and a run of the same commit.
- **Docs** architecture, features and changelog.

### 2026-11-14 a started Shuttrix build ends

- **Problem** a Shuttrix release takes about 40 minutes, and `memories` gets a push to `main` more often than that. From 2026-11-12 the sweep cancelled each Shuttrix build for the next commit, so no release reached the phone. On 2026-11-14 the release of `e072cb7` lost its running APK job to `83a442a` at 02:27 UTC.
- **Changes** `status/superseded.ts` gets `finishOnceStarted`: `Shuttrix release` and `Shuttrix checks` of `memories`. A newer commit replaces their run only while no job of it has started. Their workflows set `cancel-in-progress: false`, so GitHub keeps one running build and the newest waiting push.
- **Test** `status/superseded.test.ts` keeps a run with a started job and cancels a run whose jobs all wait. A started run of another workflow still gets cancelled.
- **Docs** architecture and changelog.

### 2026-11-29 a push keeps the nightly Play bundle

- **Problem** from 2026-11-29 the Store release job of the workspace starts each nightly Play bundle with `workflow_dispatch`. A push to `main` while the bundle waited for a `heavy` runner or built would have replaced it, as a newer commit of the same workflow and branch.
- **Changes** `replaced` in `status/superseded.ts` matches a `workflow_dispatch` run only with a newer `workflow_dispatch` run. A push run still gets replaced by a newer push or run by hand.
- **Test** `status/superseded.test.ts` keeps a run by hand beside a newer push, and replaces it with a newer run by hand.

### 2026-12-06 fresh cross-workflow branch cancellation

- **Policy** a newer branch revision supersedes every unfinished Checks,
  Release, scheduled or manually started workflow for the previous SHA,
  including work on the runner already in progress. Identical SHA jobs
  coexist; forks are isolated by source repository.
- **Speed** native GitHub source-branch concurrency stops an older run of
  the same workflow when the new run starts. The fallback sweep runs at
  server startup and every 10 seconds, refreshing branch heads within 20
  seconds if the GitHub API quota allows it. A disconnected dashboard or
  GitHub cancel refusal can delay final termination.
- **Cost** authored PR searches no longer run inside the cancellation sweep;
  only an open dashboard page fetches and caches that data.
- **Verification** unit tests distinguish new branch commits from old
  workflow_run callbacks and verify that urgent refresh does not serve stale
  branches.

### 2026-12-08 Preserve cancellation evidence across rapid pushes

- **Why** the newest run in a workflow may start after an earlier run was cancelled. Selecting it first loses the valid cause from an intervening push.
- **Acceptance** choose the newest eligible different-commit run in the same source branch and workflow whose creation time falls within five minutes before the cancellation. Exclude later starts, skipped runs, same-SHA retries and other source scopes. Keep the existing attribution heuristic and active cancellation policy unchanged.
- **Tests** cover rapid consecutive pushes, same-SHA retries, time boundaries and unrelated workflows or forks.
- **Docs** features, architecture and changelog.

### 2026-12-11 main gates survive an unrelated newer push

- **Why** on 2026-12-10 the sweep force cancelled 4 of 4 main runs of `Kinetic spatial determinism` in `workbench-soft.github.io`. That workflow runs only when `apps/games/src/shared/spatial/**` changes, so the newer main commit started no run of it and the gate never finished. Run 48660099067 died 28 s after the unrelated push `29c5d0ce`. Main checks are the required evidence for a merged change, and the org rule names the same repo, workflow and source branch.
- **Changes** `replacementRuns` in `status/superseded.ts` keeps the cross-workflow scope on PR and feature branches. On `main` and `master` the new `status/default-branch-replacements.ts` stops a run only for a newer run of the same workflow with a different commit. A `workflow_run` run there takes the order of its commit's newest push or dispatch, so a late callback of an older commit stops no newer run and a newer callback still replaces it. `cancelledByGitHub` already matched per workflow and stays as it is.
- **Tests** `status/default-branch-replacements.test.ts` keeps a path-filtered main run beside an unrelated newer push and stops it for a newer run of its own workflow. `status/superseded.test.ts` moves the cross-workflow cases to a feature branch.
- **Docs** the Behaviour section above, features, architecture and changelog.
