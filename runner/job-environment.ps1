# Dot-sourced by runner/install.ps1 to write each Windows runner's launch files and job environment.
function Write-RunnerEnvironment([string]$runnerDir, [string[]]$toolDirs, [string]$toolCache, [bool]$heavy) {
	Set-Content -LiteralPath (Join-Path $runnerDir 'start.cmd') -Encoding ascii -Value "@echo off`r`nset `"PATH=$($toolDirs -join ';');%PATH%`"`r`ncall `"%~dp0run.cmd`""
	$path = $toolDirs + ([Environment]::GetEnvironmentVariable('Path', 'Machine') -split ';') + ([Environment]::GetEnvironmentVariable('Path', 'User') -split ';')
	Set-Content -LiteralPath (Join-Path $runnerDir '.path') -Encoding ascii -Value (($path | Where-Object { $_ } | Select-Object -Unique) -join ';')

	# The setup-* actions then download a tool once for every runner, not once per runner.
	$jobVars = [ordered]@{ LANG = 'en_US.UTF-8'; RUNNER_TOOL_CACHE = $toolCache; AGENT_TOOLSDIRECTORY = $toolCache }
	# action-setup puts PNPM_HOME, and with it the pnpm store, in _temp, which the runner wipes after each job.
	# The runners keep a store of their own and copy from it: a hardlink shares the file with old
	# checkouts and dev clones, and a delete of any link fails reads of the others with EBUSY.
	$jobVars.pnpm_config_store_dir = Join-Path $workRoot '_pnpm-store'
	$jobVars.pnpm_config_package_import_method = 'copy'
	# A node_modules made from the old store gets replaced without a prompt.
	$jobVars.pnpm_config_confirm_modules_purge = 'false'
	# Windows build 26300 stops this elevated runner from following a true symlink, and pnpm makes those.
	# The preload turns each into a junction, in the steps that call pnpm without ci/actions/setup too.
	$jobVars.NODE_OPTIONS = '--require "{0}"' -f ((Join-Path (Split-Path $cleanHook) 'pnpm-junctions.cjs') -replace '\\', '/')
	# With the PC's mise, every job installed its 25 global tools and failed when a session held or
	# swapped one, such as "github-mcp-server\2.0.3 is being used by another process".
	$jobVars.MISE_DATA_DIR = $miseData
	$jobVars.MISE_GLOBAL_CONFIG_FILE = Join-Path $miseData 'config.toml'
	# Without CARGO_HOME or RUSTUP_HOME, mise looks on PATH for a rustup when it can't follow the
	# rustup proxies in ~/.cargo/bin, and found its own rustup shim in _mise\shims. That shim ran
	# mise again, which waited for the rust install lock its parent held: app-updater Release run
	# 48470866685 hung 3 hours on FENRIR, and every rust install on the PC waited behind it.
	# Named homes make mise call ~/.cargo/bin/rustup.exe itself.
	$jobVars.CARGO_HOME = Join-Path $HOME '.cargo'
	$jobVars.RUSTUP_HOME = Join-Path $HOME '.rustup'
	if (Test-Path -LiteralPath $androidHome) { $jobVars.ANDROID_HOME = $androidHome; $jobVars.ANDROID_SDK_ROOT = $androidHome }
	# Two jobs downloading the same SDK part at once leave it half written, so jobs only read the SDK.
	$jobVars.'ORG_GRADLE_PROJECT_android.builder.sdkDownload' = 'false'
	# The runner reads .env too. It copies each action's zip from this folder in place of a download, so
	# "Set up job" stops fetching checkout, mise-action and the rest on every job. That took 1 to 3 minutes
	# when GitHub throttled it. The runner only reads the folder: runner\cache-actions.ps1 fills it, and
	# every runner shares it.
	$jobVars.ACTIONS_RUNNER_ACTION_ARCHIVE_CACHE = $actionCache
	# Before each job the hook cleans the work folder (runner/clean-work.ps1) and lowers a heavy job (runner/job-priority.ps1).
	$jobVars.ACTIONS_RUNNER_HOOK_JOB_STARTED = $cleanHook; if ($heavy) { $jobVars.RUNNER_HEAVY = '1' }
	Set-Content -LiteralPath (Join-Path $runnerDir '.env') -Encoding ascii -Value ($jobVars.GetEnumerator() | ForEach-Object { "$($_.Key)=$($_.Value)" })
}
