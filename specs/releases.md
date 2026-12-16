# Releases

## One-pager

- **Moved** since 2026-11-26 the Release on CI, Build locally, Install and Install Dev buttons live in the Apps tab of Archon, the launcher in `workspace`. The local-ci status page dropped its Releases tab, so the sections below record how it worked until then. The release of this repo stays as written.
- **Problem** a person needs a release on CI or an APK built from the newest `main` and installed on a phone.
- **Fix** the Releases page dispatches supported CI releases, builds locally in a temporary clone and installs either APK through ADB. Install Dev also unlocks the developer settings of the app.
- **How** CI runs target `main`; local builds use each supported app's build script and the latest fetched `main`.
- **Risks** a local build needs its app clone, build script and signing or build secrets on this PC. ADB needs one authorized phone.
- **This repo** Release starts from main source pushes or a manual run, independently of Checks.

## What it does for the person

A qualifying main push gets a GitHub release independently of Checks
in this repo, such as `v2026.10.30.1`. Its notes list the commits since the
release before. From the Releases page, a person can also dispatch an app's
release workflow on `main`, install its published APK over ADB, or build an
APK from the latest `main` in a temporary clone and install that build.
Install Dev installs the published APK, then unlocks the app's developer
settings with the key in `WORKBENCH_DEV_KEY`.

## User flows

1. A PR merges into `main`.
2. `Checks` and Release start independently on the push.
3. Release tags the commit and publishes the notes on the Releases page.
   A newer source revision supersedes the old release.
4. To release by hand, the person chooses an app and presses **Release on CI**.
   Local CI dispatches its release workflow against `main`. While it is queued
   or running, the button is gray and disabled. A second dispatch is also
   rejected server-side if the workflow is already active.
5. After an APK release appears, the person presses **Install** to download
   that APK and install it on the single ADB device. **Install Dev** installs
   the same APK, then opens the app's unlock link through `adb shell`.
6. An active release or CI build exposes **Force stop**, which confirms and requests
   GitHub's force-cancel. Local builds offer **Force stop local build**, which
   terminates the spawned process tree and marks the build as cancelled.
7. To build on this PC, the person presses **Build locally**. Local CI fetches
   `origin/main`, builds in a temporary clone, then offers **Install local**.
8. To free Actions storage, the person presses **Clean old APK releases &
   artifacts**, reads the preview and confirms.

## How it works

- **`.github/workflows/release.yml`** publishes the current main source from a push or manual run.
  It runs on `ubuntu-latest`, free for a public repo.
- **`.github/scripts/next-version.sh`** picks the tag: the date, then the
  number of the release that day.
- **`.github/scripts/release-notes.sh`** writes the notes from the commits
  since the last tag.
- **Release actions** the dashboard dispatches an app's release workflow on
  `main` and reports the GitHub run. `status/release-workflow.ts` finds the
  workflow with no list kept by hand.
- **Local build** the dashboard builds each app whose clone has
  `scripts/build-apk.sh`, at the root or in `apps/<app>`, from the
  latest `main` in a temporary clone, then passes the resulting APK to the
  existing ADB installer.
- **Install Dev** `status/dev-phone.ts` reads the app id from the tag:
  `com.workbenchsoft.<app without dashes>`, with `memories-mobile` and
  `speed-camera-map` kept as renamed. `status/install-apk.ts` sends the
  unlock link through `adb shell` stdin, so the key stays out of process
  arguments. The browser only learns whether the key is set.
- **Storage cleanup** `status/storage-cleanup*.ts` previews, then deletes
  finished artifacts and all but the newest APK release of each app.

## Limits

- **Local build setup** an app needs a local clone, a `scripts/build-apk.sh`
  entry point and any signing or build secrets on this PC.
- **APK path** the build script MUST leave its APK in `dist/` beside its
  `scripts/` folder.
- **ADB** installation requires exactly one authorized phone in `adb devices`.
- **Install Dev key** `WORKBENCH_DEV_KEY` holds the 64 hex characters the
  apps check. A new key breaks the unlock, since the apps hold the hash.
- **CI workflow** manual dispatch is available only for apps with a release
  workflow that accepts `workflow_dispatch`.
- **Temporary files** the build clone is removed after each run. The APK stays
  in the OS temp folder until install, or up to 6 hours; the next local build
  clears expired folders.

## Changes

### 2026-12-17 Publish LocalCI directly from main

REL02 moves the LocalCI notes workflow to main source pushes and verifies
the current main revision before publishing. Quality diagnostics report
separately.

### 2026-11-09 Release starts after Checks

- **Why** a Release that waited in `wait-for-checks.sh` held one of the 8 PC
  runners, so Checks starved and releases timed out.
- **Changes** Release starts on `workflow_run` once Checks pass on `main`. A
  run from the page's Release button checks Checks of the commit once and
  stops unless they passed. The script and its test go.

### 2026-11-07 clean up GitHub Actions storage

- **Why** GitHub can block APK artifact uploads after the shared Actions storage quota fills.
- **Changes** Releases offers a preview and confirmation before deleting completed-run artifacts in all unarchived org repos and all but the latest published APK-bearing release per app. The shared release repo also holds desktop and web assets, which remain untouched. Drafts and prereleases are excluded.
- **Protection** active workflow artifacts are skipped; the dashboard does not cancel or delete runs. Inventory is paginated fully before any deletion; errors and counts are shown. Each delete request uses the server-side GitHub token.
- **Permissions** GitHub token needs Actions write for artifact deletion and Contents write in the shared release repo for release deletion. GitHub can take time to refresh its quota accounting.
- **Files** `dashboard/status/storage-cleanup*.ts` and `dashboard/cards/storage-cleanup-button.tsx`.

### 2026-11-05 build releases alongside Checks

- **Why** waiting for Checks and unrelated open PRs delays the release build.
- **Changes** push starts both workflows; only publication waits for matching Checks.
- **Docs** README, architecture, features, user flows and changelog.

### 2026-10-30 a release after each passing check

- **Why** the repo had checks and shipped no release, so a merge left no
  tagged point to go back to.
- **Changes** the Release workflow and its two scripts come from the
  `repo-ci` templates. `.gitattributes` keeps LF endings on `*.sh`.
- **Steps** this spec, then the workflow and scripts, then the docs.
- **Docs** `README.md`, `CHANGELOG.md` and `docs/features.md`.

### 2026-11-01 public repo on GitHub runners

- **Why** the repo goes public, and a fork PR on the PC runner would run its code on the PC.
- **Changes** Checks runs on `windows-latest` with `jdx/mise-action` for pushes and PRs. Release runs on `ubuntu-latest`. The install job goes, since the update task already runs every 5 minutes. `mise.toml` pins node and pnpm for the hosted runners, and an MIT `LICENSE` comes in.
- **Docs** `README.md`, `CHANGELOG.md`, `docs/architecture.md`, `docs/user-flows.md` and `specs/auto-update.md`.

### 2026-11-05 manually release and build an app

- **Why** the person needs a manual CI release and a local build from the
  latest `main`, with both APKs installable on the phone over ADB.
- **Changes** the Releases page dispatches app release workflows on `main`,
  starts a local Android build in a separate worktree and installs its APK
  through ADB. Existing published APK installation stays available.
- **Steps** spec, release controls and server actions, app build runner,
  release documentation.
- **Docs** `README.md`, `CHANGELOG.md`, `docs/features.md`,
  `docs/user-flows.md` and `docs/architecture.md`.

### 2026-11-09 one release at a time

- **Why** the 2026-11-05 change dropped the `release` concurrency group, so two
  pushes close together could pick the same version tag and the second failed.
- **Changes** the release job holds the `release` group again, with
  `cancel-in-progress: false`, so a later push waits in line and keeps its
  Checks wait. `wait-for-checks.sh` gets its run bit and the shell lint.

### 2026-11-09 Install Dev for every app

- **Why** Lumiere releases had no Install Dev button, since the dashboard
  kept a list of 8 apps by hand.
- **Changes** `status/dev-phone.ts` reads the app id from the release tag,
  and keeps a line only for the renamed apps.
- **Docs** `README.md`, `docs/features.md`, `docs/user-flows.md` and
  `docs/architecture.md`.

### 2026-11-11 Release on CI for every app

- **Why** the Release on CI button showed only for the 9 apps in
  `status/release-config.ts`. The person could not release the rest again
  from the latest `main`.
- **Changes** each app row takes its release workflow from the run that made
  its newest release, by workflow id. A repo with no release yet takes its
  newest release or deploy run. The server finds the workflow again from the
  org status, so the page can't dispatch an arbitrary workflow. The button
  works on an app whose release already exists.
- **Docs** `README.md`, `CHANGELOG.md`, `TODO.md`, `docs/architecture.md`, `docs/features.md` and
  `docs/user-flows.md`.
- **No list** the person wants no app list kept by hand, so
  `release-config.ts` goes. The workflow comes from the run that published
  the newest release, read from the repo's runs of the 6 hours before it and
  kept per tag. A file named for a release or deploy, then the one workflow
  whose YAML has `workflow_dispatch` and `gh release create`, answer when no
  run does. Inputs keep their defaults. The local build finds
  `scripts/build-apk.sh` at the clone root or in `apps/<app>`, and the
  newest APK in `dist/` beside it. `shuttrix` and `updater` map to the
  memories and app-updater repos. The old list sent media-organizer to a repo
  that no longer exists.

### 2026-11-13 each stopped release says what happened

- **Why** the person wants the cause of a failed or stopped release at first sight: the error and its stack trace, the newer run that replaced it, a stop by Local CI, or a PC turned off mid build.
- **Error** an errored row shows the failed job and step, the error line in bold and the last log lines of that step up to the error, with a link to the full log. The error line comes from the job annotations, or from the log when the only annotation is the exit code.
- **Replaced** a run GitHub cancelled through `concurrency` says a newer run of the same workflow replaced it, with links to that run and its commit.
- **Local CI** a run the page force cancelled names the reason from `cancel-reasons.jsonl`: Force stop on this page, failed Checks of the same commit, or a newer commit.
- **PC off** a job whose runner got a shutdown signal or lost contact with GitHub says the PC turned off, restarted or lost its network, with the runner and the step.
- **Other** a timeout, a full disk or a cancel by a person on GitHub get their own line. A run with no annotation says so.
- **Changes** `status/run-failure.ts` reads the annotations and the log of the failed or cancelled job, once per job. `status/latest-releases.ts` finds the newer run of a replaced build. `cards/release-detail.tsx` draws the reason.
- **Test** `status/run-failure.test.ts` covers each annotation kind and the log cut on the farnear lint log of run 43329810179.
- **Docs** `docs/features.md`, `docs/architecture.md` and `CHANGELOG.md`.

### 2026-11-18 a push that changes no code cuts no release

- **Why** a push of `TODO.md` or another file outside the code still cut a release once Checks passed, and the update task then installed the same code again. The org moves each repo to the shared `affected` step of `workbench-soft/ci`.
- **Step** `release.yml` runs `workbench-soft/ci/actions/affected@main` with `since: release` after the checkout. It compares the commit with the last `v*` tag, and the version and publish steps run only on `run=true`. A run by hand ships anyway. The repo is one product, so it needs no `.github/affected.json`.
- **Proof** `mise x -- node ci/scripts/affected.ts --since release` on `4ec3bf5`: base `0631b41`, with only the `TODO.md` commits after it, gives `run=false`. Base `0631b41^`, with the cloud card change of #141, gives `run=true`.
- **Docs** `CHANGELOG.md`.

### LG webOS TV cache-first status and installation

- LG TV aliases, local IP addresses and developer pairing keys are persisted by the webOS `ares-setup-device` CLI on the Local CI host PC. A cached TV is validated live; merely being saved does not imply it is online.
- The 30-second Local CI status poll reads those cached profiles and checks installed Lumiere versions directly, **without running SSDP multicast every time**. On first use (no saved profile) SSDP discovers TVs for read-only preview.
- The **Find new TVs** button explicitly rescans SSDP even when saved profiles exist. New TVs are displayed as unpaired; they must be paired using the Lumiere double-click installer on the PC before browser-triggered installation.
- The browser installation action delegates to Lumiere's shared `webos/scripts/install-all-tvs.ts` entrypoint. That script uses paired TV profiles before SSDP and can be told to rediscover via `LUMIERE_REFRESH_TVS=1` or the CMD `--refresh-tvs` argument. No passphrase is handled by the dashboard.
- A stale or unreachable TV is reported as unavailable, not silently considered updated. Cache entries remain stable unless explicitly reconfigured in webOS CLI.

### 2026-11-26 Moved to Archon

- **Why** Archon's Apps and Sites tabs repeated these buttons, and the
  Releases tab missed apps with no recent CI run.
- **Changes** the status page drops the cards, the server actions and their
  `status/*` modules. Spec: `specs/ci-status-page.md`.
- **Docs** `README.md`, `docs/features.md`, `docs/architecture.md`,
  `docs/user-flows.md`.
