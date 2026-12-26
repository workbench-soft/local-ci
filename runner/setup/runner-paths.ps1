# The folders and names of the runners of runner/install.ps1, which sets the variables used here.

# WinGet installs mise as a symlink in WinGet\Links. Windows 11 build 26300 refuses an elevated
# process that follows a link the user made: "The symbolic link cannot be followed because its
# type is disabled". The admin run stopped there on FENRIR, before it installed the CI tools and
# pruned the stale shims. So this run calls the file the link points to.
function Resolve-LinkTarget([string]$path) {
	$item = Get-Item -LiteralPath $path -Force
	if ($item.LinkType -ne 'SymbolicLink') { return $path }
	$target = @($item.Target)[0]
	if (-not [IO.Path]::IsPathRooted($target)) { $target = Join-Path (Split-Path $path) $target }
	return $target
}

function Get-Runner([int]$number) {
	$suffix = if ($number -eq 1) { '' } else { "-$number" }
	$taskSuffix = if ($number -eq 1) { '' } else { " $number" }
	return [pscustomobject]@{
		Dir = Join-Path $HOME "actions-runner\$org$suffix"
		Name = "$env:COMPUTERNAME$suffix"
		# Windows can't start a .bat past 260 characters, and Expo's CMake writes one deep in node_modules.
		Work = Join-Path $workRoot $number
		Task = "GitHub Actions runner ($org$taskSuffix)"
		# The first runners carry heavy, so the label survives a lower count.
		Labels = if ($number -le $heavyCount) { "$labels,heavy" } else { $labels }
	}
}

# WindowsApps holds a WSL bash and a Store stub for python, both ahead of the
# real ones. The runner takes the bash for shell: bash from its own PATH, which
# start.cmd sets. Steps take PATH from .path. Both put Git's bash and the
# installed Python first, so run this script again after installing a tool.
function Get-ToolDirs {
	$git = Get-Command git -CommandType Application -ErrorAction SilentlyContinue | Where-Object { $_.Source -like '*\Git\cmd\git.exe' } | Select-Object -First 1
	$gitRoot = if ($git) { Split-Path (Split-Path $git.Source) } else { Join-Path $env:ProgramFiles 'Git' }
	# The gh of runner/gh comes first, so a bash step retries a call that never reached GitHub.
	$dirs = @($ghRetryDir, "$gitRoot\bin", "$gitRoot\usr\bin")
	# install.ps1 puts mise's python in the shims and python3 forwarders in .local\bin. A shim then finds the real mise.exe, not WinGet's link.
	$dirs += (Join-Path $miseData 'bin'), (Join-Path $HOME '.local\bin'), (Join-Path $miseData 'shims')
	return $dirs
}
