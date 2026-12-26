# Fills the action cache of the runners. runner/install.ps1 runs this file in its own scope.

$toolCache = Join-Path $HOME 'actions-runner\_tool'
New-Item -ItemType Directory -Force -Path $toolCache | Out-Null
$actionCache = if ($env:RUNNER_ACTION_CACHE) { $env:RUNNER_ACTION_CACHE } else { Join-Path $HOME 'actions-runner\_actions-cache' }
New-Item -ItemType Directory -Force -Path $actionCache | Out-Null
Write-Step "Filling the action cache in $actionCache"
# A download that fails leaves the runners to fetch that action themselves. A job with a time cap
# keeps a stalled download from holding the install: Invoke-WebRequest -TimeoutSec in Windows
# PowerShell 5.1 covers the connect and the headers, not a body that stops coming.
$cacheMinutes = if ($env:RUNNER_CACHE_MINUTES) { [int]$env:RUNNER_CACHE_MINUTES } else { 15 }
$cacheJob = Start-Job -ScriptBlock { param($path) & $path } -ArgumentList (Join-Path $runnerRoot 'cache-actions.ps1')
try {
	$finished = Wait-Job $cacheJob -Timeout ($cacheMinutes * 60)
	Receive-Job $cacheJob -ErrorAction Continue
	if (-not $finished) { Write-Host "The action cache took over $cacheMinutes minutes, so it stops here. The runners fetch the rest themselves." }
} catch { Write-Host "The action cache stays as it is: $($_.Exception.Message)" }
Remove-Job $cacheJob -Force
