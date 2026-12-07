# Dashboard browser check speed

The browser accessibility step took 191 seconds in [Checks run 47780214423](https://github.com/workbench-soft/local-ci/actions/runs/47780214423). The four viewport and theme combinations ran in one test file with a single worker.

## Acceptance

- Run the desktop and narrow viewport suites in separate files with at most two workers.
- Keep both themes, all existing states, assertions, screenshots, timeouts and the production build. Do not retry or skip failing tests.
- Each suite retains its own browser context, server, ephemeral port and temporary directory. Screenshot paths remain unique by viewport and theme.
- Verify all main Checks and release gates. Compare the browser step against the baseline on the same Windows runner class before claiming a speedup.
