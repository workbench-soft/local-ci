function Test-SetupWingetReady {
	if (-not (Get-Command winget.exe -ErrorAction SilentlyContinue)) { return $false }
	try {
		$version = Get-SetupNativeOutput 'winget.exe' @('--version')
		# Older clients use Microsoft's retired CDN and cannot install the toolchain reliably.
		return $version -match '^v?(\d+(?:\.\d+){2,3})(?:[-+].*)?$' -and [version]$Matches[1] -ge [version]'1.6.3482'
	} catch { return $false }
}

function Install-SetupWinget {
	$repairNeeded = -not (Test-SetupWingetReady)
	if ($repairNeeded) {
		Write-SetupStep 'Installing or repairing Windows Package Manager'
		if (-not (Get-Command winget.exe -ErrorAction SilentlyContinue)) {
			try { Add-AppxPackage -RegisterByFamilyName -MainPackage Microsoft.DesktopAppInstaller_8wekyb3d8bbwe -ErrorAction Stop } catch { }
			Update-SetupPath
		}
		if (-not (Test-SetupWingetReady)) {
			# Microsoft documents this bootstrap for a fresh Windows Sandbox without the Store.
			Install-PackageProvider -Name NuGet -MinimumVersion 2.8.5.201 -Force | Out-Null
			Install-Module -Name Microsoft.WinGet.Client -Scope AllUsers -Repository PSGallery -Force | Out-Null
			Import-Module Microsoft.WinGet.Client
			Repair-WinGetPackageManager -AllUsers -Latest | Out-Null
			Update-SetupPath
		}
	}
	if (-not (Test-SetupWingetReady)) {
		throw 'Windows blocked package-manager setup or repair. WinGet 1.6.3482 or newer must run successfully. Ask the device administrator to allow App Installer, then run this command again.'
	}
	if ($repairNeeded) { Invoke-SetupNative 'winget.exe' @('source', 'update', '--name', 'winget', '--disable-interactivity') }
	Invoke-SetupNative 'winget.exe' @('--version')
}

function Install-SetupPackage([string]$Id, [string[]]$Extra = @()) {
	& winget.exe list --id $Id --exact --accept-source-agreements --disable-interactivity | Out-Null
	if ($LASTEXITCODE -eq 0 -and -not $Extra.Count) { return }
	Write-SetupStep "Installing $Id"
	$arguments = @('install', '--id', $Id, '--exact', '--source', 'winget', '--silent', '--accept-source-agreements', '--accept-package-agreements', '--disable-interactivity') + $Extra
	Invoke-SetupNative 'winget.exe' $arguments @(0, 3010)
	Update-SetupPath
}

function Install-SetupBuildTools {
	$vswhere = Join-Path ${env:ProgramFiles(x86)} 'Microsoft Visual Studio\Installer\vswhere.exe'
	if (Test-Path -LiteralPath $vswhere) {
		$installed = Get-SetupNativeOutput $vswhere @('-latest', '-products', '*', '-requires', 'Microsoft.VisualStudio.Component.VC.Tools.x86.x64', '-property', 'installationPath')
		if ($installed) { return }
	}
	$override = '--quiet --wait --norestart --add Microsoft.VisualStudio.Workload.VCTools --includeRecommended'
	Install-SetupPackage 'Microsoft.VisualStudio.2022.BuildTools' @('--force', '--override', $override)
	if (-not (Test-Path -LiteralPath $vswhere)) { throw 'Visual C++ Build Tools did not finish installing.' }
	$installed = Get-SetupNativeOutput $vswhere @('-latest', '-products', '*', '-requires', 'Microsoft.VisualStudio.Component.VC.Tools.x86.x64', '-property', 'installationPath')
	if (-not $installed) { throw 'The Visual C++ compiler is still missing. Restart Windows if its installer requested it, then run setup again.' }
}
