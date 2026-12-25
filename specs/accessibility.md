# Dashboard accessibility regression coverage

## Goal

Give the authored Local CI dashboard an independent, repeatable accessibility
baseline. Each rendered test suite has an asynchronous `is accessible` test with
an awaited, no-argument `toBeAccessible()` assertion. Existing Node tests of CI,
runner, cancellation, release and housekeeping logic remain independent.

## Rendered interface

Browser checks run the production Next build with the dashboard's real CSS and
server/client components. The existing demo GitHub data supplies controlled busy,
idle, failed, offline and empty states. Test-only service fixtures must intercept
external operations and keep cancellation, cloud routing, self-healing and store
release scheduling disabled. A test cannot act on the real organization or PC.

Cover the Status and Trends tabs, machine and repository filters, live and finished
runs, error details, runner information, trend controls and housekeeping dialogs.
Exercise keyboard focus, hover and expanded states in both supported color schemes,
at desktop and narrow viewport sizes. Close each browser context independently.

Housekeeping checks exercise the real preview action, dismiss its browser-owned
confirmation and scan the resulting page, then scan an unavailable-inventory
error. The service fixture rejects every GitHub write. The browser's own native
confirmation is verified through its dialog API; it has no authored DOM to scan.

Keep the header visible without painting it over the main scrolling area, and
retain independent scrolling for long lists. Chart axes use readable HTML labels
over the unchanged data graphics; a narrow screen can scroll the chart and read
the same values in its data table.

## Readiness and assertions

Wait for a visible application state before scanning. The shared matcher then
settles DOM changes, fonts, transitions, animations and visible frames. Configure
reduced motion before navigation, fail timeouts and browser errors, and use no
arbitrary sleeps or automatic scan retries.

Keep all applicable WCAG A/AA rules and text contrast. Unresolved contrast fails.
Fix product markup, layout or colors when a scan finds an issue. Do not suppress
rules, hide audited controls or keep a baseline of accepted violations.

The outer viewport shell uses `overflow: clip`; it is not a second scroll box.
The main area and its long lists retain their normal scrolling. Browser audits
use unmodified axe, retain all rules and reject unresolved measurements.

The real-browser baseline checks both semantics and styles. Discovery also scans
the frontend `app` and `cards` directories so any new DOM component suites must
include their own independent audit. Pure status and runner logic stays outside
the rendered-suite requirement.

## Delivery

Install the shared package as a development dependency from its immutable versioned
archive in `dashboard/vendor`. A standalone checkout must install with the frozen
lockfile. Connect coverage and the browser suite to the existing Windows Checks
job after its production build. Retain lint, formatting, type checking, Node tests
and script checks. Deliver through a reviewed PR, merge only after required checks
pass, then verify main Checks and the built dashboard.

## Progress

The implementation and peer review are complete. The unchanged Workspace 0.1.1
release, digest and file manifest are pinned in the frozen lockfile. The production
build, directory coverage, lint, types and script checks pass. All 80 browser states
pass with unmodified axe and no retries in the local Chromium 158 fallback. The
existing Node suite passes 202 tests with 7 existing platform skips.

PR 177 and main Windows Checks passed with the pinned browser. The merged source
is `19d37afb79d6e8c3cf9f49b2c836815a38f84d73`. The normal Release workflow publishes
version notes after main Checks; the Windows update task installs the dashboard.

## Classifier correction — 4 December 2026

Adopt official accessibility-checks 0.1.6 and rerun complete DOM and browser
directory discovery. The correction rejects reassigned exported helpers and
their aliases when they can render, so earlier discovery evidence is not enough.
Keep the existing runtime suites and unmodified pinned axe engine.

The 347,262-byte archive has SHA-256
`a0f8c4d82ec37bc96be985d9ddddf2b2a0a116f377359c100440ad6a5e4b458d`.
All 61 packed source files and modes match the release source
`4997aafd44c41e5bc80b8bb9ab97cfa11e5433e8`, package tree
`4a0b4e6336b3dc9a43dcdbf02c932e0149a7cd97`, with only documented package metadata
normalization. Frozen installation, complete discovery and required PR/main checks
must pass on this follow-up before it is accepted.

The local frozen 0.1.6 installation matches every one of the 61 archived files
and executable modes. The complete `app`, `cards` and `a11y` discovery command
passes with no missing checks. The lockfile changes only the shared archive's
version, path and integrity; required CI still runs the production build and all
existing browser and Node tests before merge.

### Verified delivery

[PR 179](https://github.com/workbench-soft/local-ci/pull/179) merged the 0.1.6
adoption at `1b54ff09c7fc09a27e7d768476950d05944142ed`.
[Main Checks](https://github.com/workbench-soft/local-ci/actions/runs/47333730465)
and [Release](https://github.com/workbench-soft/local-ci/actions/runs/47334344997)
passed for that commit, and the version tag
[v2026.12.04.4](https://github.com/workbench-soft/local-ci/releases/tag/v2026.12.04.4)
resolves to it. This verifies the normal CI and release gates. An installed
machine's current dashboard version remains a separate operational observation.

## Provider control acceptance

[E2E-LOCALCI-01](https://github.com/workbench-soft/workspace/blob/main/specs/e2e-tests.md)
keeps full busy-page scans in their own scenarios. Both Blacksmith keyboard
and Oracle pause, reload and re-enable journeys use a separate one-repo
synthetic inventory, as housekeeping does, to leave room for required fresh reads.
All original role/state, target-size and accessibility assertions remain;
saves require the actual confirmation and no error message. The production
limiter remains active.

The store regression fills its real rolling budget using intercepted
requests, proves a held preflight sends no write, and verifies a fresh
retry after the window expires. No live credentials, policy or routes change.
This isolates a reproduced refusal mechanism; the earlier browser failure
did not record an error message, so its exact cause and post-merge browser
acceptance remain unverified.

## 2026-12-25: text follows the browser's text size

- **Why** the dashboard set its text in px, so a person who sets larger text in
  the browser saw only the shared buttons grow. The retry button of a run's
  timings also sat past the right edge of the table at 768 px.
- **Change** the text sizes and line heights of `dashboard/app/` are in rem,
  and 12 px labels take the shared caption size. At the default size each
  element keeps its place and size. The retry stays at the left edge, in view.
  The search field and the bulk purge fit the card at 320 px with 200% text.
- **Checks** a render of 4 fixture states at 320, 390, 768 and 1280 px, 100%
  and 200% text, light and dark: the shared buttons stay on the page, 44 px or
  taller, with no cut text. `status/text-size.test.ts` refuses a new px size.

## 2026-12-26: one test for each page state (WBS-40)

- **Package** accessibility-checks 0.2.11 replaces 0.1.6.
- **States** each page state is its own `describe` with a `beforeEach` and one
  `is accessible` test. The four theme and width pairs are Vitest projects, so
  each state is written once. The states and assertions of the old matrix stay.
- **Coverage** `pnpm a11y:coverage` checks `dashboard/a11y` in browser mode and all
  of `dashboard` in DOM mode. The second check runs from the repo root, since a
  status test imports the runner installer.
