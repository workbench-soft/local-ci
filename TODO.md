# TODO

## Code

- [ ] `runner/gh` reruns a whole command whose first request went out: `--paginate` prints pages again, and `release create` makes a second draft when the upload host fails. `gh secret set X < file` retries with empty stdin. [app-audit]
- [ ] `runner/mise-ci.toml` keeps actionlint, pnpm and rust at `latest`. Pin them. [app-audit]
- [ ] Run the runners under their own Windows account, so jobs can't read the admin token in `dashboard\.env.local` (needs a new account and paths for mise, Gradle and the Android SDK). [app-audit]
- [ ] Restart the old page task when an `install.ps1` build fails. [app-audit]
- [ ] The CSP holds `frame-ancestors` only, while release notes render as HTML. Add a `script-src` policy with nonces. [app-audit]
- [ ] `cancellation-history.tsx` shows a raw ISO time. Show it as a readable time. [app-audit]

## Setup

- [ ] Delete the stale build folders on C: (denied): the old `_work` folders, the old uv cache, the old Gradle caches and what the dropped move left on D:. The script skips a folder a runner or a program still uses, so run it after a restart of the PC. In PowerShell: [build-folders-to-d]

  ```powershell
  powershell -NoProfile -ExecutionPolicy Bypass -File "$env:WBS_ROOT\local-ci\scripts\person-steps\free-c-drive.ps1"
  ```

- [ ] Register the Mac as a CI runner (login): this PC has no SSH connection to the Mac. On the Mac, in Terminal: [mac-setup]
  1. Run `gh auth status`. If it says you are not logged in, run `gh auth login -s admin:org` and follow it.
  2. `cd` into the local-ci clone and run `git pull`.
  3. Run `./install.sh`, then `./runner/install.sh`. The second one registers the Mac runner in workbench-soft.
  4. Check that `~/actions-runner/install.log` shows "Filling the action cache" end within a few minutes.
  5. Open `https://github.com/organizations/workbench-soft/settings/actions/runners` and check that the Mac runner shows "Idle".
- [ ] Surfshark on this PC (security setting): open Surfshark, then Settings, then VPN settings, then Bypasser. Add `C:\ci`, `%USERPROFILE%\actions-runner` and `gh.exe`, or turn Surfshark off. Its drops on 2026-11-08 to 2026-11-10 lined up with TLS timeouts in CI jobs. [ci-runner]
- [ ] Memories desktop signing key (secret): copy the key and its password from `%USERPROFILE%\.config\memories` into the password manager. Then reinstall the Memories desktop app once with the install command (key rotated 2026-10-30, memories#42). [accounts]
- [ ] A fine-grained token for the status page in place of the `gh` login (secret: a person makes the PAT). [accounts]
