# Dashboard accessibility

The dashboard keeps its header above the main scrolling area. Navigation links
identify the current machine and period, selected counts keep readable contrast,
and run/history links remain distinguishable from surrounding text in both themes.

Charts retain their data graphics and use readable HTML axis labels. Open **Each
day as a table** to read every plotted series, including outcomes, median build
and wait times, and their slowest tenth (p90). On a narrow screen, focus a chart
or table and scroll horizontally to reach every day or column.

## Regression checks

From the repository root, run `mise run a11y` to check coverage, build the actual
dashboard and run the browser matrix. To run the existing build separately, use
`mise x -- pnpm --dir dashboard build`, then
`mise x -- pnpm --dir dashboard a11y:browser`.

The matrix opens 26 page states in light and dark themes at
desktop and phone widths. It includes Status and Trends, filters, keyboard focus, hovered actions, expanded
details, busy/idle/error/offline/empty services, and housekeeping confirmation and
error states. The browser's own confirmation is checked and answered through
Playwright's dialog API, and the page around it gets the normal audit. The cloud
provider buttons run in their own project at phone width.

The test starts the real production Next server with its normal components and
CSS. Only external services use the existing demo fixture, inside a private
temporary directory. The fixture rejects writes and unexpected external requests,
and disables background actions. Browser, server and temporary-directory cleanup
run even after failure.

Each page state in `dashboard/a11y` has its own `describe`: a `beforeEach` that opens
the page and acts, and one `is accessible` test that awaits the no-argument
`toBeAccessible()` matcher. `pnpm a11y:coverage` checks this for every test file under
`dashboard`, so a new one is covered without a list. Pure status/runner logic keeps
its Node tests. The shared matcher waits for observable state, DOM stability,
fonts, animations and frames; violations and unresolved contrast fail without
automatic retries or rule exclusions.

## Package and delivery

The development dependency is the unchanged Workspace accessibility-checks 0.2.11
release. Its archive, digest and per-file source manifest are retained in
`dashboard/vendor`, and its lockfile installs frozen. The provenance record is in
[the vendor README](../dashboard/vendor/README.md).

Windows Checks runs the directory gate, production build and the same matrix with
the pinned Playwright browser before the PR can merge. Main Checks and the normal
release remain the final delivery gates. The implementation contract and current
acceptance status are in [the specification](../specs/accessibility.md).

The 0.1.6 adoption was merged through
[PR 179](https://github.com/workbench-soft/local-ci/pull/179). Both
[main Checks](https://github.com/workbench-soft/local-ci/actions/runs/47333730465)
and [Release](https://github.com/workbench-soft/local-ci/actions/runs/47334344997)
passed for `1b54ff09c7fc09a27e7d768476950d05944142ed`.
The version tag [v2026.12.04.4](https://github.com/workbench-soft/local-ci/releases/tag/v2026.12.04.4)
identifies that source. Release publishes version notes; the existing Windows
update task installs the dashboard. These CI records do not independently confirm
which version a particular running machine has installed.
