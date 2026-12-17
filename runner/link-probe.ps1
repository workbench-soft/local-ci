# Reads a file through a fresh directory symlink and a junction, as Next's standalone build and
# OpenNext do. guitar-upscale's deploy failed on FENRIR-4 with "UNKNOWN: unknown error, stat"
# (errno -4094) under .next\standalone, where Windows error 1463 ("its type is disabled") ends up.
# Exit 1 means a job on this PC can't follow links. symlink-evaluation.ps1 runs it after its fix,
# and the Link probe workflow of workspace runs it in jobs, which run elevated like the runner.
param([string]$Root = $env:RUNNER_TEMP)
if (-not $Root) { $Root = [IO.Path]::GetTempPath() }
$dir = Join-Path $Root "link-probe-$PID"
$admin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
Write-Host "Runner $env:RUNNER_NAME on $env:COMPUTERNAME, elevated: $admin, Windows build $([Environment]::OSVersion.Version.Build)"
Write-Host ((fsutil behavior query SymlinkEvaluation 2>&1) -join "`n")
# The values behind the setting, and a group policy that can hold it.
foreach ($key in "HKLM:\SYSTEM\CurrentControlSet\Control\FileSystem", "HKLM:\SOFTWARE\Policies\Microsoft\Windows\Filesystems\NTFS") {
	$values = Get-ItemProperty -LiteralPath $key -ErrorAction SilentlyContinue
	if ($values) { $values.PSObject.Properties | Where-Object Name -match "Sym" | ForEach-Object { Write-Host "$key $($_.Name) = $($_.Value)" } }
}

$failed = @()
try {
	New-Item -ItemType Directory -Force -Path (Join-Path $dir 'target') | Out-Null
	Set-Content -LiteralPath (Join-Path $dir 'target\probe.txt') -Value 'ok'
	# mklink makes the links as Next does: an absolute and a relative directory symlink, and a junction.
	$links = [ordered]@{ 'symlink' = "/d `"$dir\abs`" `"$dir\target`""; 'relative symlink' = "/d `"$dir\rel`" target"; 'junction' = "/j `"$dir\junction`" `"$dir\target`"" }
	$names = @{ 'symlink' = 'abs'; 'relative symlink' = 'rel'; 'junction' = 'junction' }
	foreach ($kind in $links.Keys) {
		$made = cmd /c "mklink $($links[$kind])" 2>&1
		if ($LASTEXITCODE -ne 0) { Write-Host "${kind}: could not make it: $made"; $failed += $kind; continue }
		try {
			$text = [IO.File]::ReadAllText((Join-Path $dir "$($names[$kind])\probe.txt")).Trim()
			Write-Host "${kind}: read '$text' through the link"
		} catch {
			Write-Host "${kind}: FAILED to read through the link: $($_.Exception.Message)"
			$failed += $kind
		}
	}
} finally {
	cmd /c "rd /s /q `"$dir`"" 2>$null
}
if ($failed) {
	Write-Host "::error::This runner can't follow $($failed -join ', ') links. Run runner/install.ps1 of local-ci as admin on $env:COMPUTERNAME; it turns local symlink evaluation back on."
	exit 1
}
