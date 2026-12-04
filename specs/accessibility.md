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

## Readiness and assertions

Wait for a visible application state before scanning. The shared matcher then
settles DOM changes, fonts, transitions, animations and visible frames. Configure
reduced motion before navigation, fail timeouts and browser errors, and use no
arbitrary sleeps or automatic scan retries.

Keep all applicable WCAG A/AA rules and text contrast. Unresolved contrast fails.
Fix product markup, layout or colors when a scan finds an issue. Do not suppress
rules, hide audited controls or keep a baseline of accepted violations.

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
pass, then verify main Checks and the release used by the updater.

## Progress

The dashboard source and existing demo fixture are inventoried. Implementation,
browser verification, final package vendoring and delivery are pending.
