# Dot-sourced by runner/job-environment.ps1: the PATH that each Windows runner's steps read from .path.
# A shim of the PC's mise (%LOCALAPPDATA%\mise\shims, from the User PATH) runs the PC's tools, not the
# jobs' own. The jobs' shim for a tool their config lacks looks further down PATH, finds that other shim
# and stops: "mise x resolved jq to ...\mise\shims\jq.exe, which is another shim, not the tool". Memories
# Desktop release run 49989776958 failed so on FENRIR-3. Only the shim folders in $toolDirs stay.
function Get-JobPath([string[]]$toolDirs, [string[]]$machine, [string[]]$user) {
	$own = @($toolDirs | Where-Object { $_ } | ForEach-Object { $_.TrimEnd('\') })
	$path = @($toolDirs) + @($machine) + @($user) | Where-Object { $_ } | Where-Object {
		$dir = $_.TrimEnd('\')
		$own -contains $dir -or $dir -notmatch '\\mise\\shims$'
	}
	return ($path | Select-Object -Unique) -join ';'
}
