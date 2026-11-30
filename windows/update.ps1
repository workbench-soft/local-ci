# Installs the newest release of this checkout. It moves the default branch to
# the newest release tag, then runs dashboard\install.ps1 when the page code
# changed and runner\install.ps1 when the runner code changed. The task
# "local-ci update" runs it every 5 minutes and at logon, and Release starts it
# after each release. -Register adds that task. START.cmd runs it with
# -FromStart, after it took the install lock itself. The task also restarts
# each runner GitHub shows offline, through windows\runner-watchdog.ps1.
param(
	[switch]$Register,
	# Prints each step, and builds the page when it was never installed.
	[switch]$FromStart
)
# Windows PowerShell turns git's stderr into an error under Stop, so each step checks the exit code instead.
$ErrorActionPreference = 'Continue'
. (Join-Path $PSScriptRoot 'boot-task.ps1')
. (Join-Path $PSScriptRoot 'runner-watchdog.ps1')

$root = Split-Path $PSScriptRoot -Parent
$taskName = 'local-ci update'
$stateDir = Join-Path $HOME '.local-ci'
$logFile = Join-Path $stateDir 'update.log'
# runner\install.ps1 leaves no mark of its own, so this file holds the commit it last installed.
$runnerFile = Join-Path $stateDir 'runner-commit'
$pageTask = 'local-ci dashboard'
$env:GH_PAGER = 'cat'

# Interactive keeps the git login in the Windows credential store in reach, so
# the task runs only while the person is logged in. conhost --headless hides the window.
function Register-UpdateTask {
	if (-not (Test-IsAdmin)) { exit (Start-AsAdmin $PSCommandPath @('-Register')) }
	$user = "$env:USERDOMAIN\$env:USERNAME"
	$action = New-ScheduledTaskAction -Execute 'conhost.exe' -Argument "--headless powershell.exe -NoProfile -ExecutionPolicy Bypass -File `"$PSCommandPath`"" -WorkingDirectory $root
	$triggers = @((New-ScheduledTaskTrigger -AtLogOn -User $user), (New-ScheduledTaskTrigger -Once -At (Get-Date) -RepetitionInterval (New-TimeSpan -Minutes 5)))
	$principal = New-ScheduledTaskPrincipal -UserId $user -LogonType Interactive -RunLevel Highest
	$settings = New-ScheduledTaskSettingsSet -ExecutionTimeLimit (New-TimeSpan -Hours 4) -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -MultipleInstances IgnoreNew
	Register-ScheduledTask -TaskName $taskName -Action $action -Trigger $triggers -Principal $principal -Settings $settings -Force -ErrorAction Stop | Out-Null
	Write-Host "The task `"$taskName`" installs each new release every 5 minutes and at logon."
}

function Write-Log([string]$text) {
	if ($FromStart) { Write-Host $text }
	New-Item -ItemType Directory -Force -Path $stateDir | Out-Null
	Add-Content -LiteralPath $logFile -Encoding utf8 -Value "$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss') $text"
}

# A checkout on another branch is someone's work, so only the default branch moves.
# Returns $false when the checkout can't reach the newest release.
function Update-Checkout {
	$branch = git -C $root rev-parse --abbrev-ref HEAD
	$default = (git -C $root rev-parse --abbrev-ref origin/HEAD 2>$null) -replace '^origin/', ''
	if (-not $default) { $default = 'main' }
	if ($branch -ne $default) {
		if ($FromStart) { Write-Host "On branch $branch, so the code stays as it is." }
		return $false
	}
	git -C $root fetch --quiet --tags origin 2>$null
	if ($LASTEXITCODE -ne 0) { Write-Log 'git fetch failed'; return $false }
	# Release tags read v2026.10.31.2, so a version sort puts the newest first.
	$tag = git -C $root tag --list 'v*' --sort=-v:refname | Select-Object -First 1
	if (-not $tag) { return $true }
	git -C $root merge-base --is-ancestor $tag HEAD
	if ($LASTEXITCODE -eq 0) {
		if ($FromStart) { Write-Host "Code at   $(git -C $root log -1 --format='%h %s')" }
		return $true
	}
	# Agents edit TODO.md in this checkout, and the edit would stop the merge.
	# Git puts it back after the merge, or keeps it in the stash when it clashes.
	$output = git -C $root merge --ff-only --autostash --quiet $tag 2>&1
	if ($LASTEXITCODE -ne 0) { Write-Log "git merge $tag stopped: $output"; return $false }
	if ($output) { Write-Log "git merge ${tag}: $output" }
	Write-Log "Checkout moved to ${tag}: $(git -C $root log -1 --format='%h %s')"
	return $true
}

function Get-LastCommit([string[]]$paths) { git -C $root log -1 --format=%H -- @paths }

function Read-Mark([string]$path) {
	if (Test-Path -LiteralPath $path) { (Get-Content -LiteralPath $path -Raw).Trim() } else { '' }
}

# A child process keeps an installer's exit and trap from ending this script.
# Each line reaches the log and the START.cmd window as it comes, so a long wait shows.
function Invoke-Installer([string]$script, [string[]]$scriptArgs = @()) {
	Write-Log "Running $script"
	if ($FromStart) { Write-Host 'An admin window may open with the progress. Keep both windows open until it ends.' }
	& powershell -NoProfile -ExecutionPolicy Bypass -File (Join-Path $root $script) @scriptArgs 2>&1 | ForEach-Object {
		$line = "$_"
		Add-Content -LiteralPath $logFile -Encoding utf8 -Value $line
		if ($FromStart) { Write-Host $line }
	}
	$code = $LASTEXITCODE
	Write-Log "$script exited with $code"
	return $code -eq 0
}

if ($Register) { Register-UpdateTask; exit 0 }

# The task runs as admin, so it can end a hung listener. START.cmd restarts them itself.
# This runs ahead of the lock: on 2026-11-01 a stuck install held it for over an
# hour. An install restarts a runner's task, and the 10 minute wait spares it.
if (-not $FromStart) {
	foreach ($task in Get-HungRunnerTasks) {
		Write-Log "Restarting $($task.TaskName), which GitHub shows offline"
		Restart-RunnerTask $task
	}
}

# The task skips its turn while START.cmd or another run installs. Windows frees the lock when this process ends.
if (-not $FromStart) {
	$lock = Enter-InstallLock
	if (-not $lock) { exit 0 }
}

$tasks = @(Get-ScheduledTask -ErrorAction SilentlyContinue | Select-Object -ExpandProperty TaskName)
$failed = 0

# A full drive prevents action downloads before the per-job clean hook can start.
# The five-minute updater runs outside the runners, and can clean when they are idle.
if (-not $FromStart -and $tasks -like 'GitHub Actions runner (*') {
    $workRoot = if ($env:RUNNER_WORK_ROOT) { $env:RUNNER_WORK_ROOT } else { Join-Path $env:SystemDrive 'ci' }
    $drive = Get-PSDrive -Name $workRoot.Substring(0, 1) -ErrorAction SilentlyContinue
    $lastCleanup = Join-Path $stateDir 'last-emergency-disk-clean'
    $recent = (Test-Path -LiteralPath $lastCleanup) -and (Get-Item -LiteralPath $lastCleanup).LastWriteTime -gt (Get-Date).AddMinutes(-30)
    if ($drive -and $drive.Free -lt 2GB -and -not $recent) {
        if (Get-Process Runner.Worker -ErrorAction SilentlyContinue) {
            Write-Log 'Disk critically low, but builds are active; cleanup deferred'
        } else {
            Write-Log 'Disk critically low; cleaning idle CI work folders'
            Set-Content -LiteralPath $lastCleanup -Encoding ascii -Value (Get-Date -Format 'o')
            if (-not (Invoke-Installer 'windows\clean-ci.ps1' @('-OnlyWhenIdle'))) { $failed++ }
        }
    }
}

# The uv cache grew to 86 GB in a month, since each version of a uvx MCP server keeps its
# environment there. A prune waits while a uv program holds the cache, so it starts only when
# no program runs from the cache, in practice right after a boot, and at most once a week.
$uvCache = if ($env:UV_CACHE_DIR) { $env:UV_CACHE_DIR } else { Join-Path $env:LOCALAPPDATA 'uv\cache' }
$lastPrune = Join-Path $stateDir 'last-uv-prune'
$pruned = (Test-Path -LiteralPath $lastPrune) -and (Get-Item -LiteralPath $lastPrune).LastWriteTime -gt (Get-Date).AddDays(-7)
if (-not $FromStart -and -not $pruned -and (Get-Command uv -ErrorAction SilentlyContinue)) {
	$busy = Get-CimInstance Win32_Process | Where-Object { $_.Name -in 'uv.exe', 'uvx.exe' -or "$($_.ExecutablePath)".StartsWith($uvCache, [StringComparison]::OrdinalIgnoreCase) }
	if (-not $busy) {
		Write-Log "Pruning the uv cache in $uvCache"
		Set-Content -LiteralPath $lastPrune -Encoding ascii -Value (Get-Date -Format 'o')
		Start-Process uv -ArgumentList 'cache', 'prune' -WindowStyle Hidden
	}
}

# The task leaves a checkout it can't move alone. START.cmd still installs the code on disk.
if (-not (Update-Checkout) -and -not $FromStart) { exit 0 }

$pageCommit = Get-LastCommit @('dashboard')
if (($FromStart -or $tasks -contains $pageTask) -and $pageCommit -ne (Read-Mark (Join-Path $root 'dashboard\.built-commit'))) {
	if (-not (Invoke-Installer 'dashboard\install.ps1' @('-Unattended'))) { $failed++ }
}

# The page cancels replaced runs, so a page that died starts again here, not at the next boot.
$pagePort = if ($env:DASHBOARD_PORT) { $env:DASHBOARD_PORT } else { '4280' }
if ($tasks -contains $pageTask -and -not (Get-NetTCPConnection -LocalPort $pagePort -State Listen -ErrorAction SilentlyContinue)) {
	Write-Log 'The status page is down, starting it'
	Start-ScheduledTask -TaskName $pageTask
}

$runnerCommit = Get-LastCommit @('runner', 'windows/boot-task.ps1', 'windows/defender-exclusions.ps1')
if (($tasks -like 'GitHub Actions runner (*') -and $runnerCommit -ne (Read-Mark $runnerFile)) {
	if (Invoke-Installer 'runner\install.ps1') { Set-Content -LiteralPath $runnerFile -Encoding ascii -Value $runnerCommit } else { $failed++ }
}
exit $failed
