# Puts a heavy job's Runner.Worker at below normal CPU priority; runner/clean-work-windows.sh runs it.
# Windows gives a below normal process's children its class, so each step of the job inherits it
# and a Gradle, Cargo or Tauri build yields the CPU to light jobs. See specs/ci-runner.md.
function Set-HeavyJobPriority {
	# runner/install.ps1 sets RUNNER_HEAVY in the .env of the runners with the heavy label.
	if ($env:RUNNER_HEAVY -ne '1') { return }
	# A heavy runner takes light jobs too, and nothing local names the labels a job asked for.
	$url = "repos/$env:GITHUB_REPOSITORY/actions/runs/$env:GITHUB_RUN_ID/attempts/$env:GITHUB_RUN_ATTEMPT/jobs?per_page=100"
	$job = $null
	foreach ($try in 1..2) {
		$jobs = try { (gh.exe api $url 2>$null | ConvertFrom-Json).jobs } catch { $null }
		$job = $jobs | Where-Object { $_.runner_name -eq $env:RUNNER_NAME -and $_.status -eq 'in_progress' } | Select-Object -First 1
		if ($job) { break }
		Start-Sleep -Seconds 2
	}
	if (-not $job) { Write-Host 'job-priority: GitHub did not name this job, so it keeps normal priority'; return }
	if ($job.labels -notcontains 'heavy') { return }
	# The hook runs as powershell under bash under the worker. A reused PID could loop, so the walk stops at 10.
	$id = $PID
	foreach ($hop in 1..10) {
		$process = Get-CimInstance Win32_Process -Filter "ProcessId=$id"
		if (-not $process) { break }
		if ($process.Name -ne 'Runner.Worker.exe') { $id = $process.ParentProcessId; continue }
		(Get-Process -Id $id).PriorityClass = 'BelowNormal'
		Write-Host "job-priority: heavy job, Runner.Worker $id and its steps run below normal"
		return
	}
	Write-Host 'job-priority: no Runner.Worker above the hook'
}

try { Set-HeavyJobPriority } catch { Write-Host "job-priority: skipped, $($_.Exception.Message)" }
