# Error 1463, "The symbolic link cannot be followed because its type is disabled", means
# Windows has a class of symlink evaluation off. FENRIR failed pnpm, mise, pytest and Next's
# standalone build with it, while NIFELHEIM, with local links on as Windows ships, passed. So
# each admin run prints the setting and turns local links back on unless they read ENABLED.
$state = (fsutil behavior query SymlinkEvaluation 2>&1) -join "`n"
Write-Host $state
# FENRIR answered the query with "Error 2: The system cannot find the file specified.": only
# some of the four values sat in the registry, and local links stayed refused with L2L at 1.
# A failed query writes all four, each remote class off, the strict choice. A full answer
# without local links ENABLED gets L2L only, so the remote classes keep the PC's own choice.
$classes = @(if ($state -match 'Error') { 'L2L:1', 'L2R:0', 'R2L:0', 'R2R:0' } elseif ($state -notmatch 'Local-to-local[^\n]*ENABLED') { 'L2L:1' })
if ($classes) {
	fsutil behavior set SymlinkEvaluation @classes | Out-Null
	if ($LASTEXITCODE -eq 0) {
		Write-Host "Set symbolic link evaluation $($classes -join ' ')"
	} else {
		# A group policy can hold the setting. The install goes on, and the log shows why links fail.
		Write-Warning "fsutil could not set symbolic link evaluation, exit code $LASTEXITCODE"
	}
}
# The setting alone doesn't prove it: an elevated process must still read through a fresh link.
& (Join-Path $PSScriptRoot 'link-probe.ps1') -Root $env:TEMP
if ($LASTEXITCODE -ne 0) { Write-Warning 'Jobs on this PC will fail on symbolic links until a reboot or a fix; the log above says which kind' }
