function Restart-RunnerServiceTask($Task, [string]$Directory) {
  Assert-RunnerServiceAdministrator ([Security.Principal.WindowsIdentity]::GetCurrent())
  if (-not $Task) { throw 'The member runner task is missing.' }
  $taskName = 'Workbench member runner (workbench-soft)'
  Stop-ScheduledTask -TaskName $taskName
  $listener = Join-Path $Directory 'bin\Runner.Listener.exe'
  for ($attempt = 0; $attempt -lt 30; $attempt++) {
    $running = Get-CimInstance Win32_Process -Filter "Name='Runner.Listener.exe'" |
      Where-Object { $_.ExecutablePath -eq $listener }
    if (-not $running) { break }
    Start-Sleep -Seconds 1
  }
  if ($running) { throw 'The runner did not stop safely. Rerun after the current job ends.' }
  Start-ScheduledTask -TaskName $taskName
}
