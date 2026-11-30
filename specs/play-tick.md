# Play bundle tick

## One-pager

- **Problem** GitHub fires the `Store release` cron of `workspace` hours late. On the night of 2026-11-29 it fired once, at 16:57 UTC, so 14 due apps got no Play bundle.
- **Fix** the status page server on this always-on PC starts the `bundles` job of `store-release.yml` every 15 minutes at night.
- **Window** a tick acts when the Sydney clock reads 19:00 to 08:59, the hours `scripts/play-dispatch.ts` of `workspace` works in.
- **Risks** a dispatch costs one GitHub call. A dispatch outside the dispatcher's own window does nothing harmful, since the dispatcher checks the clock again.

## How it works

- **Module** `dashboard/status/play-tick.ts` starts beside the sweep and the cloud router in `dashboard/instrumentation.ts`. Only the built server starts it, so a dev server in a worktree dispatches nothing.
- **Tick** a plain `setInterval` of 15 minutes. The first tick runs a minute after the server starts.
- **Call** `POST /repos/workbench-soft/workspace/actions/workflows/store-release.yml/dispatches` with `{"ref":"main","inputs":{"job":"bundles"}}`, through `callGitHub` and the page's token.
- **Log** each tick writes one line to `dashboard.log`: dispatched, skipped as day in Sydney, or the error. A failed call waits for the next tick.
- **Off switch** `PLAY_TICK=off` stops it, like `CANCEL_SUPERSEDED=off`.
- **Test** `dashboard/status/play-tick.test.ts` checks the night window at its edges and across daylight saving.

## History

### 2026-11-30 The PC starts the nightly Play bundles

The GitHub cron came hours late, so the PC ticks instead. The `job` input of `store-release.yml` lands with `workspace` branch `fix/play-bundles-tick`. A dispatch with an input the workflow lacks answers 422, so this merges after that one.
