$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
foreach ($module in 'common', 'winget', 'toolchain', 'lite', 'android', 'hypervisor') { . (Join-Path $PSScriptRoot "windows-$module.ps1") }
$source = $env:WBS_RUNNER_SOURCE
if (-not $source) { throw 'Start setup using setup-runner.ps1.' }
$stateRoot = Join-Path $HOME 'actions-runner'
New-Item -ItemType Directory -Force -Path $stateRoot | Out-Null
try { $lock = [IO.File]::Open((Join-Path $stateRoot 'setup.lock'), 'OpenOrCreate', 'ReadWrite', 'None') } catch {
	throw 'Another Workbench runner setup is running. Wait for that window to finish.'
}
try {
	$env:WBS_RUNNER_PROFILE = Get-SetupProfile
	Write-SetupStep "Disk profile: $env:WBS_RUNNER_PROFILE (rerun to upgrade)"
	if ($env:WBS_RUNNER_PROFILE -eq 'full') { Enable-SetupVirtualization }
	Install-SetupWinget
	if ($env:WBS_RUNNER_PROFILE -eq 'full') {
		Install-SetupToolchain $source
		Install-SetupAndroid
		Confirm-SetupEmulator
	} else { Install-SetupLite }
	if ($env:WBS_RUNNER_REBOOT_REQUIRED -eq '1') {
		$hint = Get-SetupRestartHint $stateRoot
		throw "Windows needs a restart to finish build tools or Android virtualization. Restart, then paste the same command again; installed tools are kept. $hint"
	}
	Write-SetupStep 'Configuring Chrome for Pinater when its release is available'
	& (Join-Path $source 'runner\pinater\enroll-windows.ps1')
	Write-SetupStep 'Checking existing runner registration; GitHub sign-in only if needed'
	Invoke-SetupNative $env:WBS_RUNNER_NODE @((Join-Path $source 'runner\enroll\main.mjs'))
} finally { $lock.Dispose() }
