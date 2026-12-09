# Job-start hook for one runner (C:\ci\3 or C:\ci\member); both installers copy it standalone.
# Keep settings aligned with runner/install.ps1; rationale: specs/ci-runner.md#job-start-cleanup-design.
param(
	[string]$Workspace = $env:RUNNER_WORKSPACE,
	[string]$DeleteTrash,
	[string]$EmulatorTemp = (Join-Path $env:LOCALAPPDATA 'Temp\AndroidEmulator'),
	[string]$ToolCache = $env:RUNNER_TOOL_CACHE
)

# Serialize detached trash deletion for this runner; locked files wait for a later job.
if ($DeleteTrash) {
	$mutex = [Threading.Mutex]::new($false, "Global\WorkbenchSoftTrash-$(Split-Path -Leaf $DeleteTrash)")
	try { if (-not $mutex.WaitOne(0)) { exit 0 } } catch [Threading.AbandonedMutexException] { }
	$log = Join-Path $DeleteTrash 'clean-work-trash.log'
	function Write-TrashLog([string]$Line) { Add-Content -LiteralPath $log -Value "$(Get-Date -Format 's') $Line" -ErrorAction SilentlyContinue }
	Set-Content -LiteralPath $log -Value "$(Get-Date -Format 's') start, pid $PID" -ErrorAction SilentlyContinue
	while ($trash = @(Get-ChildItem -LiteralPath $DeleteTrash -Directory -Force -Filter '_trash-*')) {
		$gone = 0
		foreach ($folder in $trash) {
			cmd /c "rd /s /q `"\\?\$($folder.FullName)`"" 2>$null
			if (Test-Path -LiteralPath $folder.FullName) { Write-TrashLog "kept $($folder.Name)" } else { $gone++; Write-TrashLog "deleted $($folder.Name)" }
		}
		if ($gone -eq 0) { break }
	}
	Write-TrashLog 'end'
	$mutex.ReleaseMutex()
	exit 0
}

# Both installers copy this file beside the hook; a member runner without it skips the priority step.
$priority = Join-Path $PSScriptRoot 'job-priority.ps1'
if (Test-Path -LiteralPath $priority) {
	try { . $priority; Set-HeavyJobPriority } catch { Write-Host "job-priority: skipped, $($_.Exception.Message)" }
}

try {
	if (-not $Workspace) { throw 'RUNNER_WORKSPACE is not set' }
	$root = Split-Path -Parent $Workspace
	$days = if ($env:RUNNER_CLEAN_DAYS) { [int]$env:RUNNER_CLEAN_DAYS } else { 3 }
	$minFreeGb = if ($env:RUNNER_CLEAN_MIN_FREE_GB) { [int]$env:RUNNER_CLEAN_MIN_FREE_GB } else { 100 }
	$keep = @('_actions', '_temp', '_tool', '_PipelineMapping', (Split-Path -Leaf $Workspace))

	New-Item -ItemType Directory -Force -Path $Workspace | Out-Null
	(Get-Item -LiteralPath $Workspace).LastWriteTime = Get-Date

	$freeGb = [IO.DriveInfo]::new($root).AvailableFreeSpace / 1GB
	$cutoff = (Get-Date).AddDays(-$days)
	$stamp = Get-Date -Format 'yyyyMMddHHmmss'
	Get-ChildItem -LiteralPath $root -Directory -Force |
		Where-Object { $keep -notcontains $_.Name -and $_.Name -notlike '_trash-*' } |
		Where-Object { $freeGb -lt $minFreeGb -or $_.LastWriteTime -lt $cutoff } |
		ForEach-Object {
			Write-Host "clean-work: removing $($_.Name), last used $($_.LastWriteTime)"
			try {
				Rename-Item -LiteralPath $_.FullName -NewName "_trash-$stamp-$($_.Name)" -ErrorAction Stop
			} catch {
				Write-Host "clean-work: $($_.Exception.Message) It stays until a later job."
			}
		}

	# Prune stale project caches, preserving completed setup-action tool installations.
	$toolDays = if ($freeGb -lt $minFreeGb) { 1 } elseif ($env:RUNNER_TOOL_CLEAN_DAYS) { [int]$env:RUNNER_TOOL_CLEAN_DAYS } else { 7 }
	$cached = @(Get-ChildItem -LiteralPath (Join-Path $root '_tool') -Directory -Force -ErrorAction SilentlyContinue)
	if ($ToolCache) {
		$cached += Get-ChildItem -LiteralPath $ToolCache -Directory -Force -ErrorAction SilentlyContinue |
			Where-Object { -not (Get-ChildItem -Path (Join-Path $_.FullName '*\*.complete') -File -Force -ErrorAction SilentlyContinue) } |
			ForEach-Object { Get-ChildItem -LiteralPath $_.FullName -Directory -Force -ErrorAction SilentlyContinue }
	}
	foreach ($folder in $cached) {
		$used = (@($folder) + @(Get-ChildItem -LiteralPath $folder.FullName -Force -ErrorAction SilentlyContinue) |
			Sort-Object LastWriteTime -Descending | Select-Object -First 1).LastWriteTime
		if ($used -ge (Get-Date).AddDays(-$toolDays)) { continue }
		Write-Host "clean-work: removing kept $($folder.FullName), last used $used"
		try { [IO.Directory]::Move($folder.FullName, (Join-Path $root "_trash-$stamp-$($folder.Parent.Name)-$($folder.Name)")) }
		catch { Write-Host "clean-work: $($_.Exception.Message) It stays until a later job." }
	}

	if (Get-ChildItem -LiteralPath $root -Directory -Force -Filter '_trash-*') {
		# WMI detaches deletion from the job lifetime; assign priority only after creation.
		$startup = New-CimInstance -ClassName Win32_ProcessStartup -ClientOnly -Property @{ ShowWindow = [uint16]0 }
		$line = "powershell.exe -NoProfile -ExecutionPolicy Bypass -File `"$PSCommandPath`" -DeleteTrash `"$root`""
		$made = Invoke-CimMethod -ClassName Win32_Process -MethodName Create -Arguments @{ CommandLine = $line; ProcessStartupInformation = $startup }
		if ($made.ReturnValue -ne 0) { Write-Host "clean-work: the trash delete did not start, code $($made.ReturnValue)" }
		elseif ($freeGb -ge $minFreeGb) { try { (Get-Process -Id $made.ProcessId -ErrorAction Stop).PriorityClass = 'BelowNormal' } catch { } }
	}
	Write-Host ('clean-work: {0:N0} GB free on the drive of {1}' -f $freeGb, $root)

	$overlays = @(Get-ChildItem -LiteralPath $EmulatorTemp -File -Filter '*.qcow2' -Force -ErrorAction SilentlyContinue |
		Where-Object { $_.LastWriteTime -lt (Get-Date).AddDays(-1) })
	if ($overlays) {
		Write-Host ('clean-work: removing {0} old emulator overlays, {1:N1} GB' -f $overlays.Count, (($overlays | Measure-Object Length -Sum).Sum / 1GB))
		$overlays | Remove-Item -Force -ErrorAction SilentlyContinue
	}

	if ($env:MISE_DATA_DIR) {
		Get-ChildItem -Path (Join-Path $env:MISE_DATA_DIR 'installs\npm-*\*') -Directory -ErrorAction SilentlyContinue |
			Where-Object { -not ($_.Attributes -band [IO.FileAttributes]::ReparsePoint) -and $_.CreationTime -lt (Get-Date).AddMinutes(-15) -and -not (Test-Path -LiteralPath (Join-Path $_.FullName 'node_modules')) } |
			ForEach-Object {
				Write-Host "clean-work: $($_.FullName) has no node_modules, removing it so mise installs it again"
				Remove-Item -LiteralPath $_.FullName -Recurse -Force -ErrorAction SilentlyContinue
			}
	}
} catch {
	Write-Host "clean-work: skipped, $($_.Exception.Message)"
}
exit 0
