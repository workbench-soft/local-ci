# The setup action of workbench-soft/ci takes this lock around each mise install of a job, in
# actions/setup/install-tools.ps1. Without it here, a runner install could change a tool folder
# while a job writes there. Both places MUST use the same name.
function Invoke-WithCiToolsLock([scriptblock]$Action, [string]$Name = 'Global\WorkbenchSoftMiseInstall', [double]$LimitSeconds = 1800) {
	$mutex = [Threading.Mutex]::new($false, $Name)
	$acquired = $false
	try {
		# A killed owner leaves the lock abandoned, and the next one gets it.
		try { $acquired = $mutex.WaitOne([TimeSpan]::FromSeconds($LimitSeconds)) } catch [Threading.AbandonedMutexException] { $acquired = $true }
		if (-not $acquired) { Write-Host 'A job still installs its tools, so the CI tools stay as they are. The next install updates them.'; return }
		& $Action
	} finally {
		if ($acquired) { $mutex.ReleaseMutex() }
		$mutex.Dispose()
	}
}
