function Install-SetupToolchain([string]$Source) {
	Write-SetupStep 'Installing Git, GitHub CLI, mise and native build tools'
	foreach ($id in 'Git.Git', 'GitHub.cli', 'jdx.mise', 'Microsoft.PowerShell', 'jqlang.jq', 'Kitware.CMake', 'Ninja-build.Ninja', '7zip.7zip', 'Microsoft.VCRedist.2015+.x64') {
		Install-SetupPackage $id
	}
	Install-SetupBuildTools
	$workRoot = Join-Path $env:SystemDrive 'ci'
	$env:MISE_DATA_DIR = Join-Path $workRoot '_mise'
	$env:MISE_GLOBAL_CONFIG_FILE = Join-Path $env:MISE_DATA_DIR 'config.toml'
	Initialize-SetupCacheDirectory $env:MISE_DATA_DIR
	if (-not (Test-Path -LiteralPath $env:MISE_GLOBAL_CONFIG_FILE)) {
		Copy-Item -LiteralPath (Join-Path $Source 'runner\mise-ci.toml') -Destination $env:MISE_GLOBAL_CONFIG_FILE
	}
	Write-SetupStep 'Installing Node, pnpm, Python, Java, Rust and the CI caches'
	Push-Location $workRoot
	try {
		Invoke-SetupNative 'mise.exe' @('trust', '--quiet', $env:MISE_GLOBAL_CONFIG_FILE)
		Invoke-SetupNative 'mise.exe' @('install', '--yes')
		Confirm-RunnerFormatter 'mise.exe' -AllowRepair:(Test-RunnerFormatterRepairSafe (Join-Path $HOME 'actions-runner'))
		Invoke-SetupNative 'mise.exe' @('reshim')
		$variables = Get-SetupNativeOutput 'mise.exe' @('env', '--json') | ConvertFrom-Json
		foreach ($property in $variables.PSObject.Properties) {
			if ($property.Name -ne 'HOME') { [Environment]::SetEnvironmentVariable($property.Name, [string]$property.Value, 'Process') }
		}
		$env:JAVA_HOME = Get-SetupNativeOutput 'mise.exe' @('where', 'java')
		$env:WBS_RUNNER_NODE = Get-SetupNativeOutput 'mise.exe' @('which', 'node')
		if (-not [IO.Path]::IsPathRooted($env:WBS_RUNNER_NODE) -or -not (Test-Path -LiteralPath $env:WBS_RUNNER_NODE)) {
			throw 'mise did not resolve an installed Node executable.'
		}
	} finally { Pop-Location }
	$git = (Get-Command git.exe -CommandType Application -ErrorAction Stop).Source
	$gitRoot = Split-Path (Split-Path $git)
	$env:Path = "$gitRoot\bin;$gitRoot\usr\bin;$env:MISE_DATA_DIR\shims;$env:Path"
	# Git Bash shell steps must resolve the real Python instead of the Windows Store alias.
	$forwarders = Join-Path $env:MISE_DATA_DIR 'bin'
	New-Item -ItemType Directory -Force -Path $forwarders | Out-Null
	[IO.File]::WriteAllText((Join-Path $forwarders 'python3'), "#!/bin/sh`nexec python `"`$@`"`n")
	[IO.File]::WriteAllText((Join-Path $forwarders 'python3.cmd'), "@python %*`r`n")
	$env:Path = "$forwarders;$env:Path"
	Invoke-SetupNative 'git.exe' @('config', '--system', 'core.longpaths', 'true')
	Set-ItemProperty -Path 'HKLM:\SYSTEM\CurrentControlSet\Control\FileSystem' -Name LongPathsEnabled -Value 1 -Type DWord
	foreach ($tool in 'node', 'pnpm', 'python', 'java', 'rustc', 'cargo', 'sccache', 'ccache') {
		if (-not (Get-Command $tool -CommandType Application -ErrorAction SilentlyContinue)) { throw "$tool is missing after installing the CI toolchain." }
		$version = Get-SetupNativeOutput $tool @('--version')
		Write-Host ($version -split "`n" | Select-Object -First 1)
	}
}
