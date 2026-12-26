# Starts the runners of runner/install.ps1. $runnerRoot and $installScript come from there.

# At 100% CPU a below normal listener missed its GitHub polls and the runners went
# offline. A child of an above normal process starts at normal, so the task priority
# can't lift the listener or the worker it spawns per job. Windows reads this key at
# each start of the program.
function Set-RunnerPriority {
	foreach ($program in 'Runner.Listener.exe', 'Runner.Worker.exe') {
		$key = "HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Image File Execution Options\$program\PerfOptions"
		New-Item -Force -Path $key | Out-Null
		# 6 is above normal.
		Set-ItemProperty -Path $key -Name CpuPriorityClass -Value 6 -Type DWord
	}
}

# A busy runner restarts from a process the WMI service owns, so the install holds no lock while
# its job runs. Its files are written already, and the restart reads them once the job ends.
function Start-Runner($runner) {
	if (-not (Test-RunnerBusy $runner)) { Restart-Runner $runner; return }
	Write-Host "$($runner.Name) is running a job, so it restarts in the background once the job ends. Its log: $($runner.Dir)\restart-when-idle.log"
	$script = Join-Path $runnerRoot 'restart-when-idle.ps1'
	$command = "powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$script`" -RunnerDir `"$($runner.Dir)`" -RunnerTask `"$($runner.Task)`" -RunnerWork `"$($runner.Work)`""
	$result = Invoke-CimMethod Win32_Process -MethodName Create -Arguments @{ CommandLine = $command }
	if ($result.ReturnValue -ne 0) { Write-Host "Could not start the background restart, error $($result.ReturnValue). The next install restarts $($runner.Name)." }
}

# The task runs this script as admin in the person's session, so gh keeps its login and UAC asks nothing.
function Register-CountTask {
	$user = "$env:USERDOMAIN\$env:USERNAME"
	$action = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument "-NoProfile -ExecutionPolicy Bypass -File `"$installScript`" -PauseOnError" -WorkingDirectory $runnerRoot
	$principal = New-ScheduledTaskPrincipal -UserId $user -LogonType Interactive -RunLevel Highest
	$settings = New-ScheduledTaskSettingsSet -ExecutionTimeLimit (New-TimeSpan -Hours 4) -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -MultipleInstances IgnoreNew
	Register-ScheduledTask -TaskName $countTask -Action $action -Principal $principal -Settings $settings -Force | Out-Null
}
