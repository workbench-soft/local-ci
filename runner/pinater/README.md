# Pinater fleet provisioning

`workbench-soft/chatgpt-auto-continue` owns the signed Chrome extension.
Its Bitwarden-based one-time setup publishes the CRX, sets the nonsecret
`PINATER_EXTENSION_ID` and `PINATER_UPDATE_URL` repository variables,
and optionally stores `PINATER_CHROME_ENROLLMENT_TOKEN` as an Actions secret
here. The token is never printed.

`pinater-enroll.yml` configures persistent runner Chrome installations every
six hours and on demand. The Windows job is enabled when the ID is set.
The macOS and Oracle jobs are opt-in through the corresponding
`PINATER_FLEET_MACOS` and `PINATER_FLEET_ORACLE` variables, to avoid
queueing jobs on absent hosts. The normal Windows/Mac bootstrap also
calls the relevant script when the machine is set up.

Windows policy uses expanded registry values beneath
`HKLM\SOFTWARE\Policies\Google\Chrome\ExtensionSettings\<id>` (DWORD for
boolean flags), or updates an existing JSON policy without replacing unrelated
settings. Re-running provisioning is safe.
Windows and macOS must be Chrome Enterprise Core enrolled or domain/MDM
managed for silent **off-store** force-install. Linux uses
`/etc/opt/chrome/policies/managed/pinater.json`; hosts without Chrome
remain compute-only. A successful policy write is not proof the extension
has installed. Verify `chrome://policy` and `chrome://extensions` on a
real signed-in profile.

Chrome account sign-in is separate from CI provisioning. Gemini worker
slots are discovered in the authenticated browser (per the Sky Altar
browser skill); browser cookies and credentials are never copied to
remote or ephemeral runners.
