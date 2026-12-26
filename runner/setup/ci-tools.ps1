# The tools that each CI job on this PC shares. runner/install.ps1 sets $miseData, $misePath and $workRoot.

. (Join-Path $PSScriptRoot 'ci-tools-lock.ps1')

# The runners install the tools once here, so 8 first jobs don't download them at the same time.
function Install-CiMise {
	# A half install left empty uv\0.13.6 and python\3.13.18 folders, and mise counted them
	# installed, which failed songfactory and the scraper. An empty version folder goes, so the install below refills it.
	Get-ChildItem -Directory -Path (Join-Path $miseData 'installs\*\*') -ErrorAction SilentlyContinue |
		Where-Object { -not (Get-ChildItem -Force -LiteralPath $_.FullName | Select-Object -First 1) } |
		ForEach-Object { Write-Host "Removing the empty install $($_.FullName)"; Remove-Item -Force -LiteralPath $_.FullName }
	New-Item -ItemType Directory -Force -Path (Join-Path $miseData 'bin') | Out-Null
	# mise-action skips its download when _mise\bin holds mise. Jobs that all started on an empty one
	# downloaded it at once, and all but the first failed on the rename into place.
	# A job's mise holds the file, and Windows refuses to overwrite a running program. The install
	# stopped there and left the runners unchanged, so the jobs keep the mise they have instead.
	$miseExe = Join-Path $miseData 'bin\mise.exe'
	try {
		Copy-Item -Force -LiteralPath $misePath -Destination $miseExe
	} catch {
		Write-Host "Kept $miseExe, a job runs it: $($_.Exception.Message)"
	}
	$config = Join-Path $miseData 'config.toml'
	Copy-Item -Force -LiteralPath (Join-Path $runnerRoot 'mise-ci.toml') -Destination $config
	mise trust --quiet $config | Out-Null
	mise set --file $config "ANDROID_HOME=$($androidHome -replace '\\', '/')" | Out-Null
	$saved = $env:MISE_DATA_DIR, $env:MISE_GLOBAL_CONFIG_FILE
	$env:MISE_DATA_DIR = $miseData
	$env:MISE_GLOBAL_CONFIG_FILE = $config
	try {
		# Not from $HOME: its .config\mise\config.toml counts as a local config there and adds the PC's tools.
		Push-Location $workRoot
		mise install --yes | Out-Host
		if ($LASTEXITCODE -ne 0) { Write-Host "mise install ended with $LASTEXITCODE, the first jobs install the rest" }
		Confirm-RunnerFormatter $misePath -AllowRepair:$repairFormatter
		mise reshim | Out-Null
	} finally {
		Pop-Location
		$env:MISE_DATA_DIR, $env:MISE_GLOBAL_CONFIG_FILE = $saved
	}
}
