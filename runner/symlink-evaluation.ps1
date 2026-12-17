# Error 1463, "The symbolic link cannot be followed because its type is disabled", means
# Windows has a class of symlink evaluation off. FENRIR failed pnpm, mise and pytest with it,
# while NIFELHEIM, with local links on as Windows ships, passed the same jobs. So each admin
# run prints the setting and turns local links back on when they are off.
$state = (fsutil behavior query SymlinkEvaluation) -join "`n"
Write-Host $state
if ($state -notmatch 'Local-to-local[^\n]*DISABLED') { return }
fsutil behavior set SymlinkEvaluation L2L:1 | Out-Null
if ($LASTEXITCODE -eq 0) {
	Write-Host 'Turned on local-to-local symbolic link evaluation'
} else {
	# A group policy can hold the setting. The install goes on, and the log shows why links fail.
	Write-Warning "fsutil could not turn on local symbolic links, exit code $LASTEXITCODE"
}
