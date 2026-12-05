$ErrorActionPreference = "Stop"
$extensionId = $env:PINATER_EXTENSION_ID
$updateUrl = $env:PINATER_UPDATE_URL
if ($extensionId -notmatch "^[a-p]{32}$" -or $updateUrl -notmatch "^https://") {
  Write-Warning "Pinater GitHub variables are not configured; skipping."
  exit 0
}

$identity = [Security.Principal.WindowsIdentity]::GetCurrent()
$principal = [Security.Principal.WindowsPrincipal]::new($identity)
if (-not $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
  Write-Warning "Runner is not elevated; cannot set the machine-wide Chrome policy."
  exit 0
}

$policyPath = "HKLM:\\SOFTWARE\\Policies\\Google\\Chrome\\ExtensionSettings"
New-Item -Path $policyPath -Force | Out-Null
$settings = @{ installation_mode = "force_installed"; update_url = $updateUrl; override_update_url = $true }
$value = $settings | ConvertTo-Json -Compress
New-ItemProperty -Path $policyPath -Name $extensionId -Value $value -PropertyType String -Force | Out-Null
Write-Host "Pinater force-install policy applied to every Chrome profile on this machine."
