# Called by windows.test.ps1 in a child scope; never invokes Windows installers.
. (Join-Path $PSScriptRoot 'windows-winget.ps1')
$script:repairCalls = [Collections.Generic.List[string]]::new()
$script:wingetReady = $false
function Get-Command { param($Name, $ErrorAction); if ($script:wingetReady) { return @{ Name = 'winget.exe' } } }
function Add-AppxPackage { param([switch]$RegisterByFamilyName, $MainPackage, $ErrorAction); $script:repairCalls.Add('register'); throw 'Not installed' }
function Install-PackageProvider { param($Name, $MinimumVersion, [switch]$Force); $script:repairCalls.Add('nuget') }
function Install-Module { param($Name, $Scope, $Repository, [switch]$Force); $script:repairCalls.Add('module') }
function Import-Module { param($Name); $script:repairCalls.Add('import') }
function Repair-WinGetPackageManager { param([switch]$AllUsers); $script:repairCalls.Add('repair'); $script:wingetReady = $true }
function Update-SetupPath { $script:repairCalls.Add('path') }
function Invoke-SetupNative { param($File, $Arguments, $SuccessCodes); $script:repairCalls.Add($File) }
Install-SetupWinget
Assert-SetupTest (($script:repairCalls -join ',') -eq 'register,path,nuget,module,import,repair,path,winget.exe') 'Missing WinGet is installed automatically'
$script:repairCalls.Clear()
Install-SetupWinget
Assert-SetupTest (($script:repairCalls -join ',') -eq 'winget.exe') 'Existing WinGet is reused'
$script:packageCalls = [Collections.Generic.List[string]]::new()
function winget.exe { $script:packageCalls.Add('list'); $global:LASTEXITCODE = 0 }
Install-SetupPackage 'Git.Git'
Assert-SetupTest ($script:packageCalls.Count -eq 1 -and $script:repairCalls.Count -eq 1) 'Installed tools are not reinstalled'
$script:wingetReady = $false
function Add-AppxPackage { param([switch]$RegisterByFamilyName, $MainPackage, $ErrorAction) }
function Repair-WinGetPackageManager { param([switch]$AllUsers) }
Assert-SetupThrows { Install-SetupWinget } 'blocked package-manager'
