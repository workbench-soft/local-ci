# Called by windows.test.ps1 in a child scope; never invokes Windows installers.
. (Join-Path $PSScriptRoot 'windows-winget.ps1')
$script:repairCalls = [Collections.Generic.List[string]]::new()
$script:wingetReady = $false
$script:wingetVersion = 'v1.10.340'
$script:sourceUpdateFails = $false
$sourceCall = 'winget.exe source update --name winget --disable-interactivity'
$versionCall = 'winget.exe --version'
function Get-Command { param($Name, $ErrorAction); if ($script:wingetReady) { return @{ Name = 'winget.exe' } } }
function Get-SetupNativeOutput {
	param($File, $Arguments)
	$script:repairCalls.Add("probe:$script:wingetVersion")
	if ($script:wingetVersion -eq 'broken') { throw 'WinGet failed to start' }
	return $script:wingetVersion
}
function Add-AppxPackage { param([switch]$RegisterByFamilyName, $MainPackage, $ErrorAction); $script:repairCalls.Add('register'); throw 'Not installed' }
function Install-PackageProvider { param($Name, $MinimumVersion, [switch]$Force); $script:repairCalls.Add('nuget') }
function Install-Module { param($Name, $Scope, $Repository, [switch]$Force); $script:repairCalls.Add('module') }
function Import-Module { param($Name); $script:repairCalls.Add('import') }
function Repair-WinGetPackageManager {
	param([switch]$AllUsers, [switch]$Latest)
	Assert-SetupTest ($AllUsers -and $Latest) 'Repair installs the latest supported client for all users'
	$script:repairCalls.Add('repair')
	$script:wingetReady = $true
	$script:wingetVersion = 'v1.10.340'
}
function Update-SetupPath { $script:repairCalls.Add('path') }
function Invoke-SetupNative {
	param($File, $Arguments, $SuccessCodes)
	$script:repairCalls.Add("$File $($Arguments -join ' ')")
	if ($Arguments[0] -eq 'source' -and $script:sourceUpdateFails) { throw 'Source refresh failed' }
}
Install-SetupWinget
Assert-SetupTest (($script:repairCalls -join ',') -eq "register,path,nuget,module,import,repair,path,probe:v1.10.340,$sourceCall,$versionCall") 'Repair refreshes only the named source after version revalidation'
$script:repairCalls.Clear()
Install-SetupWinget
Assert-SetupTest (($script:repairCalls -join ',') -eq "probe:v1.10.340,probe:v1.10.340,$versionCall") 'Supported WinGet is reused without changing its sources'
$script:packageCalls = [Collections.Generic.List[string]]::new()
function winget.exe { $script:packageCalls.Add('list'); $global:LASTEXITCODE = 0 }
Install-SetupPackage 'Git.Git'
Assert-SetupTest ($script:packageCalls.Count -eq 1 -and $script:repairCalls.Count -eq 3) 'Installed tools are not reinstalled'
foreach ($version in 'v1.6.3481', 'not a version', 'broken') {
	$script:wingetVersion = $version
	$script:repairCalls.Clear()
	Install-SetupWinget
	Assert-SetupTest (($script:repairCalls -join ',') -eq "probe:$version,probe:$version,nuget,module,import,repair,path,probe:v1.10.340,$sourceCall,$versionCall") 'An outdated or unusable client is repaired and its source refreshed in order'
}
$script:wingetVersion = 'v1.6.3482'
$script:repairCalls.Clear()
Install-SetupWinget
Assert-SetupTest (($script:repairCalls -join ',') -eq "probe:v1.6.3482,probe:v1.6.3482,$versionCall") 'The oldest supported client is reused without mutation'
$script:wingetReady = $false
$script:repairCalls.Clear()
function Add-AppxPackage { param([switch]$RegisterByFamilyName, $MainPackage, $ErrorAction); $script:repairCalls.Add('register'); $script:wingetReady = $true }
Install-SetupWinget
Assert-SetupTest (($script:repairCalls -join ',') -eq "register,path,probe:v1.6.3482,probe:v1.6.3482,$sourceCall,$versionCall") 'Registration alone also refreshes the restored client source'
$script:wingetVersion = 'v1.5.0'
$script:sourceUpdateFails = $true
$script:repairCalls.Clear()
Assert-SetupThrows { Install-SetupWinget } 'Source refresh failed'
Assert-SetupTest ($script:repairCalls[$script:repairCalls.Count - 1] -eq $sourceCall -and -not $script:repairCalls.Contains($versionCall)) 'A source update failure stops setup before reporting success'
$script:sourceUpdateFails = $false
$script:wingetReady = $false
$script:repairCalls.Clear()
function Add-AppxPackage { param([switch]$RegisterByFamilyName, $MainPackage, $ErrorAction) }
function Repair-WinGetPackageManager { param([switch]$AllUsers, [switch]$Latest) }
Assert-SetupThrows { Install-SetupWinget } 'blocked package-manager'
Assert-SetupTest (-not $script:repairCalls.Contains($sourceCall)) 'A missing client after failed repair never updates sources'
$script:wingetReady = $true
$script:wingetVersion = 'v1.5.0'
$script:repairCalls.Clear()
Assert-SetupThrows { Install-SetupWinget } '1.6.3482 or newer'
Assert-SetupTest (-not $script:repairCalls.Contains($sourceCall)) 'An unsupported client after failed repair never updates sources'
