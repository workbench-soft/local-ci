# TODO

## Mac

- [ ] Register the Mac as a CI runner (login): this PC has no SSH connection to the Mac. On the Mac, in Terminal:
  1. Run `gh auth status`. If it says you are not logged in, run `gh auth login -s admin:org` and follow it.
  2. `cd` into the local-ci clone and run `git pull`.
  3. Run `./install.sh`, then `./runner/install.sh`. The second one registers the Mac runner in workbench-soft.
  4. Check that `~/actions-runner/install.log` shows "Filling the action cache" end within a few minutes.
  5. Open `https://github.com/organizations/workbench-soft/settings/actions/runners` and check that the Mac runner shows "Idle".

## Clean the PC

- [ ] Free disk on C: (denied). The disk hit 0 GB free on 2026-11-16 and again on 2026-11-23. The 4 old `_work` folders in `%USERPROFILE%\actions-runner` date from 2026-10-30, and each runner now works in `C:\ci\<n>`. Also old APKs sit in `%TEMP%\local-ci-apk`. Auto mode denies a folder delete, so paste this in PowerShell:

  ```powershell
  Remove-Item -Recurse -Force "$env:USERPROFILE\actions-runner\workbench-soft*\_work"; Remove-Item -Recurse -Force "$env:TEMP\local-ci-apk"; mise x -- uv cache clean
  ```

- [ ] Surfshark on this PC (security setting): open Surfshark, then Settings, then VPN settings, then Bypasser. Add `C:\ci`, `%USERPROFILE%\actions-runner` and `gh.exe`, or turn Surfshark off. Its drops on 2026-11-08 to 2026-11-10 lined up with TLS timeouts in CI jobs.

## Accounts

- [ ] Memories desktop signing key (secret): copy the key and its password from `%USERPROFILE%\.config\memories` into the password manager. Then reinstall the Memories desktop app once with the install command (key rotated 2026-10-30, memories#42).
- [ ] A fine-grained token for the status page in place of the `gh` login (secret: a person makes the PAT).

## app-audit

- [ ] `runner/gh` reruns a whole command whose first request went out: `--paginate` prints pages again, and `release create` makes a second draft when the upload host fails. `gh secret set X < file` retries with empty stdin.
- [ ] `runner/mise-ci.toml` keeps actionlint, pnpm and rust at `latest`. Pin them.
- [ ] Run the runners under their own Windows account, so jobs can't read the admin token in `dashboard\.env.local` (needs a new account and paths for mise, Gradle and the Android SDK).
- [ ] Restart the old page task when an `install.ps1` build fails.
- [ ] The CSP holds `frame-ancestors` only, while release notes render as HTML. Add a `script-src` policy with nonces.
- [ ] `cancellation-history.tsx` shows a raw ISO time. Show it as a readable time.
