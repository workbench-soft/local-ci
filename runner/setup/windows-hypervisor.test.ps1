. (Join-Path $PSScriptRoot 'windows-hypervisor.ps1')
. (Join-Path $PSScriptRoot 'windows-android.ps1')
$script:system = @{ HypervisorPresent = $false }
$script:processor = @{ VirtualizationFirmwareEnabled = $false; VMMonitorModeExtensions = $true; SecondLevelAddressTranslationExtensions = $true }
$script:featureState = 'Disabled'
$script:enabledCount = 0
$script:restartNeeded = $true
$script:accelerationWorks = $true
$script:accelerationChecks = 0
function Get-CimInstance { param($ClassName); if ($ClassName -eq 'Win32_ComputerSystem') { return $script:system }; return $script:processor }
function Get-WindowsOptionalFeature { param([switch]$Online, $FeatureName); return @{ State = $script:featureState } }
function Enable-WindowsOptionalFeature {
	param([switch]$Online, $FeatureName, [switch]$All, [switch]$NoRestart)
	Assert-SetupTest ($Online -and $All -and $NoRestart -and $FeatureName -eq 'HypervisorPlatform') 'Only WHPX is enabled without rebooting the computer'
	$script:enabledCount++
	$script:featureState = if ($script:restartNeeded) { 'EnablePending' } else { 'Enabled' }
	return @{ RestartNeeded = $script:restartNeeded }
}
function Test-Path { param($LiteralPath); return $true }
function Get-SetupNativeOutput {
	param($File, $Arguments)
	$script:accelerationChecks++
	Assert-SetupTest ($Arguments.Count -eq 1 -and $Arguments[0] -eq '-accel-check') 'The installed emulator checks actual acceleration'
	if (-not $script:accelerationWorks) { throw 'Acceleration unavailable' }
	return "accel:`n0`nWHPX is installed and usable."
}
$savedReboot, $savedAndroid = $env:WBS_RUNNER_REBOOT_REQUIRED, $env:ANDROID_HOME
try {
	$env:WBS_RUNNER_REBOOT_REQUIRED = $null
	$env:ANDROID_HOME = [IO.Path]::GetTempPath()
	Assert-SetupThrows { Enable-SetupVirtualization } 'BIOS/UEFI'
	Assert-SetupTest ($script:enabledCount -eq 0) 'Missing firmware virtualization causes no OS changes'
	$script:processor.VirtualizationFirmwareEnabled = $true
	$script:processor.SecondLevelAddressTranslationExtensions = $false
	Assert-SetupThrows { Enable-SetupVirtualization } 'EPT/NPT'
	$script:processor.SecondLevelAddressTranslationExtensions = $true
	Enable-SetupVirtualization
	Assert-SetupTest ($script:enabledCount -eq 1 -and $env:WBS_RUNNER_REBOOT_REQUIRED -eq '1') 'A required restart blocks enrollment'
	Confirm-SetupEmulator
	Assert-SetupTest ($script:accelerationChecks -eq 0) 'Acceleration is deferred until after the required restart'
	$env:WBS_RUNNER_REBOOT_REQUIRED = $null
	Enable-SetupVirtualization
	Assert-SetupTest ($script:enabledCount -eq 1 -and $env:WBS_RUNNER_REBOOT_REQUIRED -eq '1') 'Pending restart does not reinstall the feature'
	$env:WBS_RUNNER_REBOOT_REQUIRED = $null
	$script:featureState = 'Enabled'
	Enable-SetupVirtualization
	Assert-SetupTest ($script:enabledCount -eq 1 -and -not $env:WBS_RUNNER_REBOOT_REQUIRED) 'Enabled WHPX is reused'
	$script:system.HypervisorPresent = $true
	$script:processor.VirtualizationFirmwareEnabled = $false
	Enable-SetupVirtualization
	Confirm-SetupEmulator
	Assert-SetupTest ($script:accelerationChecks -eq 1) 'A running hypervisor still gets the actual emulator probe'
	$script:accelerationWorks = $false
	Assert-SetupThrows { Confirm-SetupEmulator } 'cannot use hardware acceleration'
	$packages = Get-SetupAndroidPackages
	Assert-SetupTest ($packages -contains 'emulator' -and $packages -contains 'system-images;android-36;google_apis;x86_64') 'Windows launch-check prerequisites are installed upfront'
} finally { $env:WBS_RUNNER_REBOOT_REQUIRED, $env:ANDROID_HOME = $savedReboot, $savedAndroid }
