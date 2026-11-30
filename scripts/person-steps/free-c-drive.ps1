# Deletes the folders that the move of the build folders to D: left behind.
# "Build folders move to D:" in specs/ci-runner.md has the design.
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
function Get-Blocker([string]$folder, [string]$variable) {
	if ($variable) {
		$value = Get-UserVar $variable
		if (-not $value -or (Test-Under $value $folder)) { return "the user variable $variable does not name another folder yet" }
	}
	$users = @(Get-Users $folder)
	if ($users.Count) { return "$($users.Count) programs still use it, such as $($users[0].Name). Restart the PC, then run this again" }
}
# A junction to the new drive, at the folder or above it: a delete through it would empty the new folder.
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
function Get-SizeGb([string]$folder) {
	$line = robocopy $folder NUL /L /E /XJ /R:0 /W:0 /NFL /NDL /NJH /NC /NP /BYTES | Select-String '^\s*Bytes :'
	if ($line) { [double](($line.Line -split '\s+')[3]) / 1GB } else { 0 }
}

$before = Get-FreeGb
Write-Host ('{0:N1} GB free on {1} before' -f $before, $env:SystemDrive)

# Each runner's folder, with the work folder and the tool cache it uses now.
$runners = @(Get-ChildItem -Directory -LiteralPath (Join-Path $HOME 'actions-runner') -Filter "$org*" -ErrorAction SilentlyContinue |
	Where-Object { Test-Path -LiteralPath (Join-Path $_.FullName '.runner') } |
	ForEach-Object {
		$work = (Get-Content -Raw -LiteralPath (Join-Path $_.FullName '.runner') | ConvertFrom-Json).workFolder
		$tool = (Get-Content -LiteralPath (Join-Path $_.FullName '.env') -ErrorAction SilentlyContinue | Where-Object { $_ -like 'RUNNER_TOOL_CACHE=*' }) -replace '^RUNNER_TOOL_CACHE=', ''
		[pscustomobject]@{ Dir = $_.FullName; Work = if ([IO.Path]::IsPathRooted($work)) { $work } else { Join-Path $_.FullName $work }; Tool = "$tool" }
	})
function Get-RunnerBlocker([string]$folder, [string]$property) {
	$on = @($runners | Where-Object { Test-Under $_.$property $folder })
	if ($on) { return "$($on.Count) runners still use it. Run runner\install.ps1, then this again" }
}

# Folders an agent moved off C: with robocopy, since auto mode denies it a delete.
$moving = @($procs | Where-Object { $_.Name -eq 'robocopy.exe' -and $_.CommandLine -like '*moved-from-c*' })
$movingNote = if ($moving) { 'a robocopy still moves files there. Run this again once it ends' }
Remove-Stale 'D:\moved-from-c' 'D:\moved-from-c' $movingNote

$oldRoot = Join-Path $env:SystemDrive 'ci'
$blocker = Get-RunnerBlocker $oldRoot 'Work'
if (-not $blocker) { $blocker = Get-Blocker $oldRoot 'RUNNER_WORK_ROOT' }
Remove-Stale 'old work root' $oldRoot $blocker

foreach ($runner in $runners) {
	$work = Join-Path $runner.Dir '_work'
	$blocker = if ($moving) { $movingNote } else { Get-RunnerBlocker $work 'Work' }
	Remove-Stale "old _work of $(Split-Path -Leaf $runner.Dir)" $work $blocker
}

$oldTool = Join-Path $HOME 'actions-runner\_tool'
$blocker = Get-RunnerBlocker $oldTool 'Tool'
if (-not $blocker) { $blocker = Get-Blocker $oldTool '' }
Remove-Stale 'old tool cache' $oldTool $blocker

$oldUv = Join-Path $env:LOCALAPPDATA 'uv\cache'
Remove-Stale 'old uv cache' $oldUv (Get-Blocker $oldUv 'UV_CACHE_DIR')

# gradle.properties and init.d stay: the new home holds a copy, and they are small.
$oldGradle = Join-Path $HOME '.gradle'
$blocker = Get-Blocker $oldGradle 'GRADLE_USER_HOME'
foreach ($part in 'caches', 'wrapper', 'daemon', 'native', '.tmp') { Remove-Stale "old Gradle $part" (Join-Path $oldGradle $part) $blocker }

Remove-Stale 'old APKs' (Join-Path $env:TEMP 'local-ci-apk') ''

Write-Host ''
$report | ForEach-Object { Write-Host $_ }
Write-Host ('{0:N1} GB free on {1} before, {2:N1} GB now' -f $before, $env:SystemDrive, (Get-FreeGb))

if ($DryRun) { return }
Write-Host "`nLeft alone, yours to look at. Counting the sizes takes a few minutes:"
foreach ($folder in (Join-Path $env:SystemDrive 'Programming'), (Join-Path $env:LOCALAPPDATA 'Docker'), (Join-Path $env:LOCALAPPDATA 'Packages'), (Join-Path $env:TEMP 'claude')) {
	if (Test-Path -LiteralPath $folder) { Write-Host ('{0,7:N1} GB  {1}' -f (Get-SizeGb $folder), $folder) }
}
