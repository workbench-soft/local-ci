$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
foreach ($module in 'common', 'winget', 'toolchain', 'android', 'hypervisor') { . (Join-Path $PSScriptRoot "windows-$module.ps1") }
$source = $env:WBS_RUNNER_SOURCE
if (-not $source) { throw 'Start setup using setup-runner.ps1.' }
$stateRoot = Join-Path $HOME 'actions-runner'
New-Item -ItemType Directory -Force -Path $stateRoot | Out-Null
try { $lock = [IO.File]::Open((Join-Path $stateRoot 'setup.lock'), 'OpenOrCreate', 'ReadWrite', 'None') } catch {
	throw 'Another Workbench runner setup is running. Wait for that window to finish.'
}
try {
	Assert-SetupSpace
	Enable-SetupVirtualization
	Install-SetupWinget
	Install-SetupToolchain $source
	Install-SetupAndroid
	Confirm-SetupEmulator
	if ($env:WBS_RUNNER_REBOOT_REQUIRED -eq '1') {
		throw 'Windows needs a restart to finish the build tools or Android virtualization setup. Restart, then paste the same command again; installed tools are kept. No runner was registered.'
	}
	Write-SetupStep 'Opening GitHub to verify your Workbench membership'
	Invoke-SetupNative $env:WBS_RUNNER_NODE @((Join-Path $source 'runner\enroll\main.mjs'))
} finally { $lock.Dispose() }
