$ErrorActionPreference = "Stop"
$token = $env:PINATER_CHROME_ENROLLMENT_TOKEN
if (-not $token) { Write-Warning "PINATER_CHROME_ENROLLMENT_TOKEN is not configured; skipping."; exit 0 }

$identity = [Security.Principal.WindowsIdentity]::GetCurrent()
$principal = [Security.Principal.WindowsPrincipal]::new($identity)
if (-not $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
  Write-Warning "Runner is not elevated; cannot write machine Chrome policy. Run the runner service with highest privileges."
  exit 0
}

$chrome = @("$env:ProgramFiles\Google\Chrome\Application\chrome.exe", "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe") |
  Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $chrome) { Write-Host "No system-level Chrome found on this runner; skipping browser enrollment."; exit 0 }

foreach ($path in @("HKLM:\SOFTWARE\Google\Chrome\Enrollment", "HKLM:\SOFTWARE\WOW6432Node\Google\Chrome\Enrollment")) {
  $managed = Get-ItemProperty -Path $path -Name dmtoken -ErrorAction SilentlyContinue
  if ($managed.dmtoken) { Write-Host "Chrome already has a management token; leaving existing enrollment unchanged."; exit 0 }
}
$policy = "HKLM:\SOFTWARE\Policies\Google\Chrome"
$current = Get-ItemProperty -Path $policy -Name CloudManagementEnrollmentToken -ErrorAction SilentlyContinue
if ($current.CloudManagementEnrollmentToken -and $current.CloudManagementEnrollmentToken -ne $token) {
  throw "A different Chrome enrollment token is already configured; refusing to overwrite it."
}
New-Item -Path $policy -Force | Out-Null
New-ItemProperty -Path $policy -Name CloudManagementEnrollmentToken -Value $token -PropertyType String -Force | Out-Null
Write-Host "Chrome enrollment token is configured for this machine. All Chrome profiles are covered."
