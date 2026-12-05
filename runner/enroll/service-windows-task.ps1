function Assert-RunnerServiceAdministrator($Identity) {
  $principal = [Security.Principal.WindowsPrincipal]::new($Identity)
  if (-not $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
    throw 'Start setup-runner.ps1 and accept the Windows administrator prompt.'
  }
}

function Get-RunnerCommandProcessor { return Join-Path ([Environment]::GetFolderPath('System')) 'cmd.exe' }

function Assert-RunnerServiceRunning($Task, [string]$Directory) {
  if (-not $Task -or $Task.State -ne 'Running') { throw 'The runner task is not running yet.' }
  $listener = Join-Path $Directory 'bin\Runner.Listener.exe'
  $process = Get-CimInstance Win32_Process -Filter "Name='Runner.Listener.exe'" | Where-Object { $_.ExecutablePath -eq $listener }
  if (-not $process) { throw 'The runner listener has not started yet.' }
  Write-Host 'Runner task and listener are running.'
}

function Start-RunnerServiceTask($Existing, [string]$Directory, [string]$Work, $Identity) {
  Assert-RunnerServiceAdministrator $Identity
  if ($Existing -and $Existing.State -eq 'Running') {
    Write-Host 'The existing runner is running; its job was left uninterrupted.'
    return
  }
  Protect-RunnerServiceDirectory $Directory $Identity.User
  Protect-RunnerServiceDirectory $Work $Identity.User
  $command = Get-RunnerCommandProcessor
  $arguments = '/d /s /c ""' + (Join-Path $Directory 'run.cmd') + '""'
  $action = New-ScheduledTaskAction -Execute $command -Argument $arguments -WorkingDirectory $Directory
  $triggers = @((New-ScheduledTaskTrigger -AtStartup), (New-ScheduledTaskTrigger -AtLogOn -User $Identity.Name))
  # S4U stores no password and cannot read the operator's credential store.
  $user = New-ScheduledTaskPrincipal -UserId $Identity.Name -LogonType S4U -RunLevel Limited
  $settings = New-ScheduledTaskSettingsSet -ExecutionTimeLimit ([TimeSpan]::Zero) -RestartCount 3 -RestartInterval (New-TimeSpan -Minutes 1) -MultipleInstances IgnoreNew -Priority 4 -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries
  $name = 'Workbench member runner (workbench-soft)'
  Register-ScheduledTask -TaskName $name -Action $action -Trigger $triggers -Principal $user -Settings $settings -Force | Out-Null
  Start-ScheduledTask -TaskName $name
}
