# Error 1463, "The symbolic link cannot be followed because its type is disabled", means
# Windows has a class of symlink evaluation off. FENRIR failed pnpm, mise, pytest and Next's
# standalone build with it, while NIFELHEIM, with local links on as Windows ships, passed. So
# each admin run prints the setting and turns local links back on unless they read ENABLED.
$state = (fsutil behavior query SymlinkEvaluation 2>&1) -join "`n"
Write-Host $state
# FENRIR answered the query with "Error 2: The system cannot find the file specified." and still
# refused local links, so anything short of an ENABLED line gets the fix.
if ($state -notmatch 'Local-to-local[^\n]*ENABLED') {
	fsutil behavior set SymlinkEvaluation L2L:1 | Out-Null
	if ($LASTEXITCODE -eq 0) {
		Write-Host 'Turned on local-to-local symbolic link evaluation'
	} else {
		# A group policy can hold the setting. The install goes on, and the log shows why links fail.
		Write-Warning "fsutil could not turn on local symbolic links, exit code $LASTEXITCODE"
	}
}
# The setting alone doesn't prove it: an elevated process must still read through a fresh link.
& (Join-Path $PSScriptRoot 'link-probe.ps1') -Root $env:TEMP
if ($LASTEXITCODE -ne 0) { Write-Warning 'Jobs on this PC will fail on symbolic links; the log above says which kind' }
