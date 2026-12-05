# Pinater browser enrollment

The `PINATER_CHROME_ENROLLMENT_TOKEN` repository secret is written by the one-time Bitwarden bootstrap in the private `chatgpt-auto-continue` repository. The scheduled workflow enrolls persistent Chrome installations on the Windows and macOS runner hosts; it does not copy browser profiles, cookies, or Google account credentials.

- Windows writes the machine-level Chrome enrollment policy and requires system-installed Chrome plus an elevated runner service.
- macOS writes the per-user enrollment token for the runner account. Each macOS user enrolls separately.
- Linux only enrolls a system-installed Google Chrome. Oracle ARM runners without Chrome are intentionally compute-only and are skipped.
- The workflow runs every six hours and on manual dispatch. New Chrome profiles on an enrolled browser receive the force-install policy from Chrome Enterprise Core automatically.
