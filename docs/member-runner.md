# Member CI runner setup

The commands at the top of [README.md](../README.md) prepare a fresh computer
and connect it to Workbench Soft's organization runner pool.

## Requirements

| Computer | Supported setup                                                                                 | Starts                                   |
| -------- | ----------------------------------------------------------------------------------------------- | ---------------------------------------- |
| Mac      | Intel or Apple Silicon; macOS 13.5+ and a version supported by Homebrew and the installed tools | launchd, while the user is signed in     |
| Windows  | Windows 10 build 19041+ or Windows 11; Intel/AMD x64; administrator account                     | Limited scheduled task at boot and logon |

Setup chooses **Lite** when free disk is 8-20 GiB (Mac) or 8-35 GiB
(Windows), and **Full** at 20 or 35 GiB respectively. Build caches and
dependencies need additional space. Rerun the **same command** after cleaning
the disk to upgrade Lite to Full without registering a new runner. Use current
macOS for full upstream tool support. Windows ARM64, Linux container jobs,
full Xcode/iOS setup and repository signing credentials are not provisioned.

## What the command does

Windows Full setup also formats and checks a temporary TypeScript file with
mise-managed oxfmt 0.75.0 before enrollment. A fresh machine automatically
reinstalls that tool once if its runtime dependencies are incomplete. A
persistent failure stops setup; a machine with registered runners never
force-reinstalls a tool that active jobs could be using.

1. Checks platform support and whether the enrollment service is ready.
2. Downloads one exact source revision into `~/actions-runner/setup/<commit>`.
3. Installs missing tools: Git, GitHub CLI, mise, Node, pnpm, Python, Rust,
   Java, cache tools, native compiler tools and Android command-line SDK,
   platforms, build tools and NDK. Windows also gets the Android emulator,
   x86 Android 36 image and Windows Hypervisor Platform. Repository workflows
   retain their own pins.
4. Downloads the correct official GitHub runner and verifies its SHA256.
5. Opens GitHub sign-in in a browser. The service checks active private or
   public organization membership and presents the computer being enrolled.
6. Passes a temporary registration token through the runner's secret
   environment input, starts the runner and checks GitHub's online status.

No GitHub password, two-factor code or personal access token is entered in
the terminal. GitHub may ask for app authorization or organization SSO.
macOS may ask for its local password and Windows for UAC approval. Standard
downloaded tool license terms are accepted by the installer. A Windows
installer that requires reboot stops with a message; reboot and rerun. If a
Lite runner was already registered, the reboot does not remove that runner.
Windows Android launch checks require hardware virtualization enabled in
BIOS/UEFI. Setup diagnoses that setting before downloading the toolchain.

## Defaults and trust

Lite has the native, read-only `self-hosted`, OS and architecture labels
assigned by GitHub **and only `lite` as a custom capability label**.
Full promotion changes only custom labels; GitHub retains its native labels.
Jobs needing Full build tools must select `local`, `android` or `heavy` in
addition to any native labels. A generic job requesting only `self-hosted`
or an OS can still use Lite, so do not route heavy jobs with native labels
alone. Lite installs Node.js and Git on Windows, or verified Node.js 22 on Mac.
The service stores a per-machine upgrade proof without exposing its GitHub
credentials. Upon upgrade, it drains current Lite jobs, restarts the service
with Full tool paths, and only then enables `local`, `android` and (Windows)
`heavy` labels. Upgrade is retryable after a network or service interruption.
The enrollment broker checks active organization membership and exact runner
identity; no owner login or new GitHub registration is necessary.

One runner processes one job at a time. **Full** has the native OS/architecture
labels plus `local` and `android`; Windows also gets `heavy`. Heavy fallback
routes currently include Windows builds and x86 Android launch checks, so
Macs do not advertise that capability. Existing CI variables and routing
are unchanged. The broker refuses enrollment when the Default runner group
allows public repositories. Members must still trust the code of permitted
repositories: jobs execute on the member's computer with their user access.

Tool paths are validated before the installer creates the runner environment
folders. The environment contains only allowlisted values and the generated
Full Windows cleanup hook.

Only the runner's own credentials remain on disk. The installer does not
save a GitHub user login for jobs. GitHub's registration credential is
organization-wide for its short validity; it cannot restrict a malicious
member to one runner name or group. The organization grants enrollment to
trusted active members. Removing a person from the org does not automatically
remove a previously registered persistent runner; an owner must remove it.

## Paths and restart

Runner files and diagnostic logs: `~/actions-runner/member-runner`.
Windows work directory: `<system drive>\ci\member`. Mac work directory:
`~/actions-runner/member-runner/_work`. Existing legacy runners are separate.

Windows task: **Workbench member runner (workbench-soft)**. macOS uses the
standard GitHub launchd service. A repeat setup keeps a running job intact.
It checks the existing local service; first enrollment additionally waits
for the broker to confirm the runner online at GitHub.

Windows cleanup remains compatible with `CLEAN-CI.cmd`: it stops and restarts
the member task alongside legacy tasks and preserves the work directory's
permissions. The per-job cleanup hook only cleans this member runner's own
workspace and caches.

## Recovery and removal

- **Enrollment pending:** an organization owner completes the
  [one-time service setup](https://github.com/workbench-soft/workbench-soft.github.io/tree/main/apps/runner-enrollment#owner-setup).
- **Login declined or timed out:** rerun and sign in with an active member.
- **Download or checksum error:** setup stops before executing that archive;
  rerun after checking connectivity. Never disable checksum verification.
- **Registered but offline:** inspect `_diag/Runner_*.log`, keep the computer
  awake and connected, then rerun setup. Do not delete `.credentials`.
- **Remove:** stop the Windows scheduled task or run `./svc.sh stop` and
  `./svc.sh uninstall` from the Mac runner folder. An organization owner
  removes this specific runner in GitHub organization Actions settings.
  Delete its folder only once jobs have stopped and registration is removed.

Tests run with `node --test runner/enroll/*.test.ts` and the platform suites.
CI also downloads, verifies and executes the actual runner on native Windows,
Intel Mac and Apple Silicon Mac without registering the hosted test machines.
