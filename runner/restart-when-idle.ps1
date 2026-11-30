# Restarts one runner once its job ends: the stop, the work folder and the boot task.
# runner\install.ps1 dot-sources it for the functions. For a busy runner it starts this script
# with -RunnerDir through Win32_Process.Create, so the install and the update task go on while
# the job runs. On 2026-11-30 the waits for two busy runners held the update for over 40 minutes.
param([string]$RunnerDir, [string]$RunnerTask, [string]$RunnerWork)
. (Join-Path $PSScriptRoot '..\windows\boot-task.ps1')

function Test-RunnerBusy($runner) {
	[bool](Get-Process Runner.Worker -ErrorAction SilentlyContinue | Where-Object { $_.Path -like "$($runner.Dir)\*" })
}

# A restart or a removal would kill the job this runner builds now.
function Stop-RunnerWhenIdle($runner) {
	if (Test-RunnerBusy $runner) { Write-Host "$($runner.Name) is running a job, waiting for it to finish" }
	# A busy queue hands the listener its next job within seconds, so a 10 s poll missed each gap
	# and runners 2 to 4 waited over an hour on 29 Oct. A 1 s poll catches the gap, and the stop
	# right after it ends the listener before it takes the next job.
	while (Test-RunnerBusy $runner) { Start-Sleep -Seconds 1 }
	Stop-ScheduledTask -TaskName $runner.Task -ErrorAction SilentlyContinue
	# Stopping the task leaves its listener running.
	Get-Process Runner.Listener, Runner.Worker -ErrorAction SilentlyContinue | Where-Object { $_.Path -like "$($runner.Dir)\*" } | Stop-Process -Force
}

# Runners registered before the short root still point at _work in their own folder.
function Set-RunnerWork($runner) {
	$file = Join-Path $runner.Dir '.runner'
	$config = Get-Content -Raw -LiteralPath $file | ConvertFrom-Json
	if ($config.workFolder -eq $runner.Work) { return }
	$config.workFolder = $runner.Work
	Set-Content -LiteralPath $file -Encoding utf8 -Value ($config | ConvertTo-Json)
}

function Restart-Runner($runner) {
	Stop-RunnerWhenIdle $runner
	Set-RunnerWork $runner
	# Jobs reach GitHub through their GITHUB_TOKEN, since the task can't read the gh login.
	# Priority 4 runs start.cmd at normal CPU, I/O and memory priority.
	Register-BootTask $runner.Task (Join-Path $runner.Dir 'start.cmd') $runner.Dir 4
}

if ($RunnerDir) {
	$ErrorActionPreference = 'Stop'
	# One wait per runner. A later install finds this one waiting and leaves it, since the restart
	# reads start.cmd and .env from disk, as that install wrote them.
	try { $lock = [IO.File]::Open((Join-Path $RunnerDir 'restart-when-idle.lock'), 'OpenOrCreate', 'ReadWrite', 'None') } catch { exit 0 }
	Start-Transcript -Append -LiteralPath (Join-Path $RunnerDir 'restart-when-idle.log') | Out-Null
	Restart-Runner ([pscustomobject]@{ Dir = $RunnerDir; Name = Split-Path $RunnerDir -Leaf; Task = $RunnerTask; Work = $RunnerWork })
	Stop-Transcript | Out-Null
	$lock.Dispose()
}
