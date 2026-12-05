param(
  [Parameter(Mandatory = $true)][string]$RunnerDirectory,
  [string]$WorkDirectory = '',
  [ValidateSet('Protect', 'Start', 'Status', 'Restart')][string]$Mode = 'Start'
)
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'service-windows-access.ps1')
. (Join-Path $PSScriptRoot 'service-windows-task.ps1')
. (Join-Path $PSScriptRoot 'service-windows-restart.ps1')
$taskName = 'Workbench member runner (workbench-soft)'
$identity = [Security.Principal.WindowsIdentity]::GetCurrent()
$profile = [Environment]::GetFolderPath('UserProfile')
$systemRoot = [IO.Path]::GetPathRoot([Environment]::GetFolderPath('Windows'))
$expectedWork = Join-Path $systemRoot 'ci\member'
if (-not $WorkDirectory) { $WorkDirectory = $expectedWork }
Assert-RunnerServicePath $RunnerDirectory (Join-Path $profile 'actions-runner\member-runner')
Assert-RunnerServicePath $WorkDirectory $expectedWork
if ($Mode -eq 'Protect') {
  Protect-RunnerServiceDirectory $RunnerDirectory $identity.User
  exit 0
}
$existing = Get-ScheduledTask -TaskName $taskName -ErrorAction SilentlyContinue
Assert-RunnerServiceOwner $existing $RunnerDirectory $identity.User
if ($Mode -eq 'Status') {
  Assert-RunnerServiceRunning $existing $RunnerDirectory
  exit 0
}
if ($Mode -eq 'Restart') {
  Restart-RunnerServiceTask $existing $RunnerDirectory
  exit 0
}
Start-RunnerServiceTask $existing $RunnerDirectory $WorkDirectory $identity
