# Self-healing CI

LocalCI's production server scans the organisation every five minutes. No
repository-specific workflow or new credential is needed: it uses the
existing dashboard GitHub authentication and repository-pinned tools.

## Recovery

- Only the latest failed check on main is eligible. Older revisions are
  never retried; a missing check for the new head is dispatched once.
- Recognized transport and runner failures receive one automatic retry.
  The existing cloud router handles runner fallback, and the superseded
  sweep handles obsolete runs. Release gates dispatch missing exact-SHA
  checks, then retry failed jobs only after checks pass. Transient release
  retries require evidence that the failure preceded publication; upload,
  deployment and store review failures are not blindly retried. A failed
  single-bundle media upload to an uncommitted Play edit can retry once
  when the log proves a transport disconnect at that endpoint, no other
  publication ran, and the exact revision's checks are green. Commit,
  permission, review and ambiguous upload failures remain excluded. If a
  signed build saved its cache but publishing failed to restore it before
  any publication, one whole-run retry preserves the original inputs and
  revision. This requires green checks on that exact revision. Skipped
  workflow-run events do not hide such failures. Successful wrappers which
  skipped publication also leave the failure eligible; only a successful
  publish or deploy step for the failed revision counts as recovery.
  The explicit target SHA in a callback's run title identifies its build;
  GitHub's raw callback head may belong to a newer main commit. An unknown
  target cannot establish recovery. A cancelled callback still stops
  automatic retries, although the original failure remains visible.
- Recognized formatter and safe lint failures are repaired in a temporary
  checkout of the exact current main revision. The controller uses pinned
  tools, not commands copied from logs. Package installs skip lifecycle
  scripts. The dashboard token is not passed to the formatter.
  The formatter discovers tracked pnpm packages and their nearest lockfile,
  Rust workspaces, and literal shfmt diff commands in the pinned mise
  configuration. Shell formatting may change only tracked shell scripts
  and recognized pre-push hooks; it cannot edit workflow YAML. Native
  formatters install only their required tool pins.
- Only tracked regular source and documentation files can change. Workflow,
  dependency, configuration and instruction files are excluded. A large
  or unsupported patch stops the repair rather than weakening a gate.
- The controller creates a corrective pull request and checks every
  registered validation workflow on the exact repair head. Deterministic
  formatter and safe lint repairs attempt a SHA-guarded merge immediately,
  without waiting for optional checks. GitHub-required protections remain.
  AI source repairs require every check to pass on the exact head; the
  originally failing jobs and steps must run and succeed, not be skipped.
  Missing evidence triggers a single automatic validation dispatch if supported;
  incomplete or still-skipped evidence blocks the merge.
  A newly exposed deterministic failure during AI validation can receive
  another fix on the same PR, up to three passes. Deterministic repairs use
  post-merge main Checks and bounded follow-up recovery.
  Transient verification failures receive one retry. AI patches may be
  followed by pinned formatting, but not another AI or lint-fix pass.
  Interrupted ref updates and confirmed successful merges are reconciled
  against the recorded head; unrelated edits are never overwritten.
- Normal main checks and releases follow the merge. Missing main checks
  are dispatched after a short grace period.
- Source-specific compilation and test diagnostics can use the existing
  logged-in Claude Code subscription for a small source-only correction; no
  API key or API credits are used. When a failing test path appears in the
  diagnostic, up to two tracked test files are supplied as read-only context,
  and their relative imports identify up to three eligible application source
  files. The model receives redacted diagnostics and sanitized test context,
  with tools and MCP connections disabled. Only supplied application source
  files can be edited. Tests, assertions, workflows, configuration,
  security-sensitive paths and dependencies cannot be changed, skipped or
  weakened. The normal checks and a substantive test or build step must pass
  before an AI correction merges. Unclear failures remain for investigation.

## Limits and operation

The controller keeps a durable ledger in dashboard/self-heal-state.json.
CI_HEAL_STATE_FILE selects a different path. Each failed run is diagnosed
once, each revision gets at most one repair PR, and a chain of automatic
repair commits stops after two merges. Verification expires after 12 hours.
A stale repair is closed without merging. An unsuccessful repair remains
visible in its PR and the dashboard log. Do not delete the ledger to
retry a failed repair: doing so loses its duplicate protection.

CI_HEAL_AI=off disables AI repairs while leaving deterministic recovery
active. AI repair is enabled for application repos, LocalCI and Workspace, but
excluded for the central CI and agent-skills repositories. The local Claude
Code subscription login must support restricted print mode; no API token is
read or stored by the controller.

CI_SELF_HEAL=off disables the controller. The production dashboard must
be running; its development server does not perform mutations.

The existing dashboard token needs Contents, Pull requests and Actions
write access in the organisation's repositories. Repository rules,
required approvals and branch protections still apply. If any operation
is refused, the controller stops rather than bypassing it.

The scratch checkout is placed in the OS temporary directory with the
prefix local-ci-heal- and removed in a finally block. It is separate from
the user's worktree and runner checkouts. An interrupted process may leave
a scratch directory; it can be deleted after the server has stopped.

## Recovery status

The Self-healing CI card shows the controller heartbeat, repair PRs,
retries, dispatches, and exhausted recovery events. A failed run being
actively repaired is not listed in Needs a hand; if the controller stops
or blocks the repair, the original failure becomes visible again.
The controller gradually audits recognized checks in repositories with
recent runs, two repositories per scan, refreshing each audit after six
hours. Unavailable audits and missing manual triggers are visible.

## Exhaustion issues and AI health

Once recovery is exhausted on a still-current failed main run, LocalCI
opens at most one GitHub issue in the affected private repository, where
issues are enabled. It never posts internal CI details to a public repo.
Only run and revision identifiers are included, not logs or source.
Delivery is reserved in the ledger before creating the issue, so an
interrupted request cannot duplicate it. Unconfirmed delivery is visible
in the dashboard; the controller does not retry an ambiguous POST.
CI_HEAL_NOTICES=off disables issue creation. CI_HEAL_NOTIFY_LOGIN optionally
assigns the issue to an existing GitHub user. GitHub notification delivery
depends on the user's notification settings and token issue permissions.

A one-time synthetic TypeScript repair probe exercises the actual local
Claude CLI and patch validator. It uses no application source, secrets,
repository writes, or workflow dispatches. The result appears in the
Self-healing CI card. A failed or interrupted probe is not automatically
repeated and does not stop deterministic recovery. The probe requires the
installed Claude CLI to support restricted print mode and the dashboard
account to have an active Claude login. It proves only the model-to-patch
path, not the complete AI repair and release cycle.

## Replay test

`dashboard/status/self-heal-replay.test.ts` runs the real controller loop on a
repo in memory, so no test touches GitHub.

- **Repair** the real pinned formatter fixes a file in a throwaway Git repo. One
  PR opens and merges.
- **Repeat** the same failed run comes twice more and opens no second PR.
- **Moved main** a repair is dropped, with no branch and no PR, when main moves
  while the formatter runs. A failure of an older revision starts no repair.
- **Limit** GitHub answers from the test's own table. The repair in
  [local-ci #317](https://github.com/workbench-soft/local-ci/pull/317) is the
  evidence for the live path.
