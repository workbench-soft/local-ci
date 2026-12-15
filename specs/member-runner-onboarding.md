# Member runner onboarding

## Goal

A fresh supported Windows or Mac computer becomes a Workbench Soft CI
runner from one terminal command. The user completes browser GitHub login
and required operating-system approvals. No registration token is copied.

## Design

- Public `setup-runner.sh` and `setup-runner.ps1` load a single source commit,
  install prerequisites and invoke a dependency-free Node enrollment client.
- An organization-installed GitHub App at `runners.workbench-soft.com`
  checks active membership and creates a temporary runner registration
  credential. Organization membership alone cannot call that GitHub API.
- The browser and polling client use distinct secrets. The service uses
  short-lived, one-use OAuth state, PKCE, browser binding and atomic credential
  consumption. No user OAuth token or registration token is printed.
- The client reads enrollment responses incrementally, limits them to 16 KiB
  of UTF-8 bytes, cancels oversized streams and reports interrupted responses
  as connection failures without exposing transport details.
- The client uses verified upstream runner archives and supplies the token
  via `ACTIONS_RUNNER_INPUT_TOKEN`. It saves only normal runner credentials.
- Environment planning is independent of filesystem writes. Validate the
  allowlisted tool paths and Full Windows hook before creating runner folders.
- One runner is added under `actions-runner/member-runner`. Legacy runners
  and global CI routing are untouched. Unsupported architectures fail early.

## Validation

Windows Full setup installs and runs a known CI formatter version
(oxfmt 0.75.0) on a temporary file. A missing runtime dependency triggers one
forced reinstall on a fresh PC, followed by the same format and check. An
unrepaired failure prevents enrollment; registered runner installations are
not force-replaced. Lite remains unchanged; repository tool pins remain in
individual repositories.

Unit tests cover unsupported systems, corrupted downloads, membership
failures, HTTP errors, credential redaction, concurrent installs, partial
registrations and retry behavior. Platform suites exercise script parsing,
package-manager failures and mocked fresh-machine paths. Native hosted jobs
execute the verified real runner's version command on all supported CPU/OS
combinations. Authenticated registration additionally needs the owner's
one-time App installation and production credential setup.

## Operational boundaries

Enrollment is disabled until the owner installs the App and supplies its
credentials. The site reports that state and installers stop before heavy
downloads. The App needs Members read and Self-hosted runners write only.
The Default group must exclude public repositories. Persistent runner tokens
are organization-wide and membership revocation does not deregister an
existing machine. Owners retain responsibility for decommissioning runners.

Native iOS builds require separate Xcode provisioning. Container actions
require Linux. The installer does not claim to provision either capability.
