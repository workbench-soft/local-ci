# Dashboard design system

The dashboard uses the pinned snapshot in `dashboard/design/vendor/wbs/` and the released package `@workbench-soft/web-ui` 0.22.0. `dashboard/app/shared-controls.css` gives the shared controls the dashboard palette. `dashboard/design/rollout.json` holds each token decision.

## Shared controls

- **Button** Copy, Purge loaded runs, Stop remaining, Clean old releases, Retry timings and the runner count buttons.

## Controls that stay local

- **Run row actions** Rerun, Retry, Stop and Purge sit in each table row at 32 px, or 40 px on a phone. The 44 px shared button would make each row taller.
- **Cloud provider buttons** a pressed text button with On or Off beside it. The shared `Button` has no pressed state, and `IconButton` needs an icon.
- **Filter chips** each chip shows a count. No shared chip is in 0.22.0.
- **Run search** the field has no visible label. The shared field needs one in 0.22.0.
- **Runner count** a number field with limits. The shared field takes text only.
- **Repo list** a form field that works from the address. The shared `Select` is controlled and adds an empty prompt.
- **Sort and time buttons** text inside a table heading or cell. No shared text button exists.
- **Folds** native `details`. No shared accordion is in 0.22.0.
