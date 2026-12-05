# Pinater local Chrome policy

The main `chatgpt-auto-continue` setup script writes the public extension ID and update URL as repository variables here, then dispatches `pinater-enroll.yml`.

- Windows writes `HKLM\\SOFTWARE\\Policies\\Google\\Chrome\\ExtensionSettings`. The runner service must be elevated for machine-wide policy.
- macOS writes the current runner user's managed preferences plist. All Chrome profiles under that macOS user inherit the policy.
- Linux writes `/etc/opt/chrome/policies/managed/pinater.json` when Google Chrome is installed and passwordless sudo or root is available.
- The workflow runs on manual dispatch, relevant main pushes, and every six hours. It reapplies policy to persistent runner hosts; new Chrome profiles inherit the force-install rule.
- Oracle ARM runners without Google Chrome are skipped. Ephemeral runners should not receive personal browser profiles or cookies.
