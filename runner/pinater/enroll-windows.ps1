$ErrorActionPreference = 'Stop'
$id = $env:PINATER_EXTENSION_ID
$url = 'https://workbench-soft.com/pinater/updates.xml'
if (-not $id) {
  try {
    $feed = (Invoke-WebRequest -UseBasicParsing -Uri $url -TimeoutSec 10).Content
    if ($feed -match 'appid="([a-p]{32})"') { $id = $Matches[1] }
  } catch { Write-Host 'Pinater not published yet; Chrome provisioning remains pending.'; exit 0 }
}
if ($id -cnotmatch '^[a-p]{32}$') { Write-Host 'Pinater extension ID not configured.'; exit 0 }
if ($env:PINATER_UPDATE_URL -and $env:PINATER_UPDATE_URL -cne $url) {
  throw 'Unexpected Pinater update URL.'
}
$identity = [Security.Principal.WindowsIdentity]::GetCurrent()
$admin = [Security.Principal.WindowsPrincipal]::new($identity)
if (-not $admin.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
  Write-Warning 'Machine-level Chrome policy needs an elevated runner bootstrap.'
  exit 0
}
$base = 'HKLM:\SOFTWARE\Policies\Google\Chrome'
$path = Join-Path $base "ExtensionSettings\$id"
New-Item -Path $path -Force | Out-Null
@{installation_mode='force_installed';update_url=$url;override_update_url='true'}.GetEnumerator() |
  ForEach-Object {
    New-ItemProperty -Path $path -Name $_.Key -Value $_.Value -PropertyType String -Force | Out-Null
  }
$token = $env:PINATER_CHROME_ENROLLMENT_TOKEN
if ($token) {
  $existing = (Get-ItemProperty -Path $base -Name CloudManagementEnrollmentToken -ErrorAction SilentlyContinue).CloudManagementEnrollmentToken
  $managed = @('HKLM:\SOFTWARE\Google\Chrome\Enrollment',
    'HKLM:\SOFTWARE\WOW6432Node\Google\Enrollment') |
    Where-Object { (Get-ItemProperty -Path $_ -Name dmtoken -ErrorAction SilentlyContinue).dmtoken }
  if (-not $managed.Count) {
    if ($existing -and $existing -ne $token) { throw 'Chrome has a different enrollment token.' }
    New-ItemProperty -Path $base -Name CloudManagementEnrollmentToken -Value $token -PropertyType String -Force | Out-Null
  }
}
Write-Host "Pinater machine Chrome policy configured for $id."
if (-not $token -and -not $managed.Count) {
  Write-Warning 'Windows off-store force-install still requires Chrome Enterprise Core enrollment or AD/Azure domain management.'
}
