# Deletes the stale build folders of the org PC, so drive C: gets its space back.
# "Build folders stay on the SSD" in specs/ci-runner.md has the design.
# Safe to run again: each step skips a folder that is gone, and leaves a folder
# that a runner or a running program still uses. -DryRun deletes no file and prints the plan.
param([switch]$DryRun)
$ErrorActionPreference = 'Stop'
$org = if ($env:RUNNER_ORG) { $env:RUNNER_ORG } else { 'workbench-soft' }
$report = New-Object System.Collections.ArrayList
$procs = @(Get-CimInstance Win32_Process)

function Get-FreeGb { [IO.DriveInfo]::new($env:SystemDrive).AvailableFreeSpace / 1GB }
function Get-UserVar([string]$name) { [Environment]::GetEnvironmentVariable($name, 'User') }
function Test-Under([string]$path, [string]$folder) {
	$path -and ($path.TrimEnd('\') + '\').StartsWith($folder.TrimEnd('\') + '\', [StringComparison]::OrdinalIgnoreCase)
}
# The programs that run from the folder or name it on their command line.
function Get-Users([string]$folder) {
	@($procs | Where-Object { $_.ProcessId -ne $PID -and ((Test-Under $_.ExecutablePath $folder) -or $_.CommandLine -like "*$folder\*") })
}
# -NeedsVariable: the folder is the default place, so it is stale only once the variable names another one.
function Get-Blocker([string]$folder, [string]$variable, [switch]$NeedsVariable) {
	$value = if ($variable) { Get-UserVar $variable }
	if ($value -and (Test-Under $value $folder)) { return "the user variable $variable still names it" }
	if ($NeedsVariable -and -not $value) { return "the user variable $variable names no other folder yet" }
	$users = @(Get-Users $folder)
	if ($users.Count) { return "$($users.Count) programs still use it, such as $($users[0].Name). Restart the PC, then run this again" }
}
# A junction at the folder or above it: a delete through it would empty the folder it points at.
function Test-Linked([string]$folder) {
	for ($at = $folder; $at -and (Split-Path $at); $at = Split-Path $at) {
		$item = Get-Item -LiteralPath $at -Force -ErrorAction SilentlyContinue
		if ($item -and ($item.Attributes -band [IO.FileAttributes]::ReparsePoint)) { return $true }
	}
	return $false
}
function Remove-Stale([string]$name, [string]$folder, [string]$blocker) {
	if (-not (Test-Path -LiteralPath $folder)) { [void]$report.Add("done  $name"); return }
	if (Test-Linked $folder) { [void]$report.Add("done  $name, $folder is a link to another folder now"); return }
	if ($blocker) { [void]$report.Add("left  $name, $blocker"); return }
	if ($DryRun) { [void]$report.Add("would delete  $name, $folder"); return }
	Write-Host "Deleting $folder"
	# node_modules holds paths over 260 characters.
	cmd /c "rd /s /q `"\\?\$folder`"" 2>$null
	if (Test-Path -LiteralPath $folder) { [void]$report.Add("left  $name, a program holds a file in $folder") }
	else { [void]$report.Add("done  $name") }
}

$before = Get-FreeGb
Write-Host ('{0:N1} GB free on {1} before' -f $before, $env:SystemDrive)

# Each runner's folder, with the work folder it uses now.
$runners = @(Get-ChildItem -Directory -LiteralPath (Join-Path $HOME 'actions-runner') -Filter "$org*" -ErrorAction SilentlyContinue |
	Where-Object { Test-Path -LiteralPath (Join-Path $_.FullName '.runner') } |
	ForEach-Object {
		$work = (Get-Content -Raw -LiteralPath (Join-Path $_.FullName '.runner') | ConvertFrom-Json).workFolder
		[pscustomobject]@{ Dir = $_.FullName; Work = if ([IO.Path]::IsPathRooted($work)) { $work } else { Join-Path $_.FullName $work } }
	})
function Get-RunnerBlocker([string]$folder) {
	$on = @($runners | Where-Object { Test-Under $_.Work $folder })
	if ($on.Count) { return "$($on.Count) runners still work there" }
}

# Folders an agent moved off C: with robocopy, since auto mode denies it a delete.
$moving = @($procs | Where-Object { $_.Name -eq 'robocopy.exe' -and $_.CommandLine -like '*moved-from-c*' })
$movingNote = if ($moving) { 'a robocopy still moves files there. Run this again once it ends' }
Remove-Stale 'old _work folders moved to D:' 'D:\moved-from-c\actions-runner' $movingNote
Remove-Stale 'old Gradle caches moved to D:' 'D:\moved-from-c\gradle' $movingNote

# Each runner works in C:\ci\<n> since 2026-10-30, and its first work folder stayed.
foreach ($runner in $runners) {
	$work = Join-Path $runner.Dir '_work'
	$blocker = if ($moving) { $movingNote } else { Get-RunnerBlocker $work }
	Remove-Stale "old _work of $(Split-Path -Leaf $runner.Dir)" $work $blocker
}

# The rest of the Gradle caches that the move to D: left behind. Gradle fills a new caches folder.
$halfCaches = Join-Path $HOME '.gradle\caches-half-moved'
Remove-Stale 'old Gradle caches' $halfCaches (Get-Blocker $halfCaches '')

# The uv cache before C:\uv-cache, a month of environments of uvx MCP servers.
$oldUv = Join-Path $env:LOCALAPPDATA 'uv\cache'
Remove-Stale 'old uv cache' $oldUv (Get-Blocker $oldUv 'UV_CACHE_DIR' -NeedsVariable)

# What the dropped plan left on D:, a hard disk on USB that is too slow for builds.
$blocker = Get-RunnerBlocker 'D:\ci'
if (-not $blocker) { $blocker = Get-Blocker 'D:\ci' 'RUNNER_WORK_ROOT' }
Remove-Stale 'work root on D:' 'D:\ci' $blocker
Remove-Stale 'Gradle home on D:' 'D:\gradle' (Get-Blocker 'D:\gradle' 'GRADLE_USER_HOME')
Remove-Stale 'uv cache on D:' 'D:\uv-cache' (Get-Blocker 'D:\uv-cache' 'UV_CACHE_DIR')

Remove-Stale 'old APKs' (Join-Path $env:TEMP 'local-ci-apk') ''

Write-Host ''
$report | ForEach-Object { Write-Host $_ }
Write-Host ('{0:N1} GB free on {1} before, {2:N1} GB now' -f $before, $env:SystemDrive, (Get-FreeGb))
