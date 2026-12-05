# WHPX is Android's recommended Windows backend; no third-party kernel driver is installed.
# https://developer.android.com/studio/run/emulator-acceleration#vm-windows
function Enable-SetupVirtualization {
	Write-SetupStep 'Checking hardware virtualization for Android launch tests'
	$system = Get-CimInstance Win32_ComputerSystem
	if (-not $system.HypervisorPresent) {
		$processors = @(Get-CimInstance Win32_Processor)
		if (-not $processors.Count -or @($processors | Where-Object { -not $_.VirtualizationFirmwareEnabled }).Count) {
			throw 'Android CI needs hardware virtualization. Enable Intel VT-x or AMD SVM in BIOS/UEFI, restart Windows, and run setup again. A virtual machine needs nested virtualization enabled by its host.'
		}
		if (@($processors | Where-Object { -not $_.VMMonitorModeExtensions -or -not $_.SecondLevelAddressTranslationExtensions }).Count) {
			throw 'This CPU does not expose the virtualization extensions needed by the Android emulator (VT-x/AMD-V and EPT/NPT). Use a compatible PC or enable nested virtualization on its host.'
		}
	}
	try { $feature = Get-WindowsOptionalFeature -Online -FeatureName HypervisorPlatform } catch {
		throw 'Windows Hypervisor Platform is unavailable or blocked by device policy. Android CI requires a Windows 10/11 installation that permits this feature.'
	}
	if ($feature.State -eq 'EnablePending') { $env:WBS_RUNNER_REBOOT_REQUIRED = '1'; return }
	if ($feature.State -eq 'Enabled') { return }
	Write-SetupStep 'Enabling Windows Hypervisor Platform for the Android emulator'
	$result = Enable-WindowsOptionalFeature -Online -FeatureName HypervisorPlatform -All -NoRestart
	$after = Get-WindowsOptionalFeature -Online -FeatureName HypervisorPlatform
	if ($result.RestartNeeded -or $after.State -eq 'EnablePending') { $env:WBS_RUNNER_REBOOT_REQUIRED = '1'; return }
	if ($after.State -ne 'Enabled') { throw 'Windows Hypervisor Platform did not finish enabling. Resolve the Windows servicing error and run setup again.' }
}

function Confirm-SetupEmulator {
	if ($env:WBS_RUNNER_REBOOT_REQUIRED -eq '1') { return }
	$emulator = Join-Path $env:ANDROID_HOME 'emulator\emulator.exe'
	$manager = Join-Path $env:ANDROID_HOME 'cmdline-tools\latest\bin\avdmanager.bat'
	if (-not (Test-Path -LiteralPath $emulator) -or -not (Test-Path -LiteralPath $manager)) {
		throw 'The Android emulator or AVD manager is missing. Run setup again to complete the SDK download.'
	}
	Write-SetupStep 'Verifying Android emulator hardware acceleration'
	try { $result = Get-SetupNativeOutput $emulator @('-accel-check') } catch {
		throw 'The Android emulator cannot use hardware acceleration. Restart Windows after enabling Windows Hypervisor Platform. If it still fails, enable VT-x/SVM in firmware or nested virtualization on the VM host. No runner was registered.'
	}
	Write-Host $result
}
