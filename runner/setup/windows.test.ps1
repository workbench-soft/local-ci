# Run with Windows PowerShell 5.1; all setup side effects below are mocked.
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'windows-common.ps1')
function Assert-SetupTest([bool]$Condition, [string]$Message) {
	if (-not $Condition) { throw "Assertion failed: $Message" }
}
function Assert-SetupThrows([scriptblock]$Action, [string]$Pattern) {
	try { & $Action } catch {
		Assert-SetupTest ($_.Exception.Message -match $Pattern) "Expected error matching $Pattern; got $_"
		return
	}
	throw "Expected an error matching $Pattern"
}
$files = @(Get-ChildItem -LiteralPath $PSScriptRoot -Filter 'windows*.ps1')
$files += Get-ChildItem -LiteralPath $PSScriptRoot | Where-Object Name -match '^(runner|ci)-.*\.ps1$'
$files += Get-Item (Join-Path $PSScriptRoot '..\install.ps1')
$files += Get-Item (Join-Path $PSScriptRoot '..\..\setup-runner.ps1')
foreach ($file in $files) {
	$errors = $null
	[void][Management.Automation.Language.Parser]::ParseFile($file.FullName, [ref]$null, [ref]$errors)
	Assert-SetupTest ($errors.Count -eq 0) "$($file.Name) parses: $errors"
	Assert-SetupTest ((Get-Content -LiteralPath $file.FullName).Count -le 100) "$($file.Name) is at most 100 lines"
}
$bootstrap = Join-Path $PSScriptRoot '..\..\setup-runner.ps1'
$helpText = (& $bootstrap -Help | Out-String)
Assert-SetupTest ($helpText -match 'Lite needs 8 GiB' -and $helpText -match 'Full needs 35 GiB') 'Help explains both profiles'
$ast = [Management.Automation.Language.Parser]::ParseFile($bootstrap, [ref]$null, [ref]$null)
$guard = $ast.Find({ param($node)
	$node -is [Management.Automation.Language.IfStatementAst] -and $node.Clauses[0].Item1.Extent.Text -like '*health.ready*'
}, $true).Clauses[0].Item1.Extent.Text
foreach ($sample in @(@{ Ready = $true; Rejected = $false }, @{ Ready = 'true'; Rejected = $true }, @{ Ready = $false; Rejected = $true }, @{ Ready = 1; Rejected = $true }, @{ Ready = $null; Rejected = $true })) {
	$health = [pscustomobject]@{ ready = $sample.Ready }
	$rejected = [scriptblock]::Create($guard).InvokeReturnAsIs()
	Assert-SetupTest ($rejected -eq $sample.Rejected) 'Enrollment readiness accepts only JSON boolean true'
}
function Invoke-SetupFakeExit([int]$Code) { $global:LASTEXITCODE = $Code }
Invoke-SetupNative 'Invoke-SetupFakeExit' @('0')
Assert-SetupThrows { Invoke-SetupNative 'Invoke-SetupFakeExit' @('42') } 'exit 42'
Assert-SetupThrows { Get-SetupNativeOutput 'Invoke-SetupFakeExit' @('17') } 'exit 17'
$shell = (Get-Process -Id $PID).Path
Assert-SetupThrows { Invoke-SetupNative $shell @('-NoProfile', '-Command', 'exit 7') } 'exit 7'
$nativeOutput = Get-SetupNativeOutput $shell @('-NoProfile', '-Command', 'Write-Output ready')
Assert-SetupTest ($nativeOutput -eq 'ready') 'Native stdout is captured without dropping exit status'
& {
  $script:freeSpace = 10GB
  function Get-PSDrive { param($Name) [pscustomobject]@{ Free = $script:freeSpace } }
  Assert-SetupTest ((Get-SetupProfile) -eq 'lite') '10 GB chooses Lite'
  $script:freeSpace = 35GB
  Assert-SetupTest ((Get-SetupProfile) -eq 'full') '35 GB chooses Full'
  $script:freeSpace = 7GB
  Assert-SetupThrows { Get-SetupProfile } '8 GB'
}
& {
  $state = Join-Path ([IO.Path]::GetTempPath()) ([Guid]::NewGuid().ToString('N'))
  try {
    New-Item -ItemType Directory -Path $state | Out-Null
    Assert-SetupTest ((Get-SetupRestartHint $state) -match 'not started') 'Fresh reboot message'
    $member = Join-Path $state 'member-runner'
    New-Item -ItemType Directory -Path $member | Out-Null
    New-Item -ItemType File -Path (Join-Path $member '.runner') | Out-Null
    Assert-SetupTest ((Get-SetupRestartHint $state) -match 'preserved') 'Lite reboot message'
  } finally { Remove-Item -Recurse -Force $state -ErrorAction SilentlyContinue }
}
$savedReboot = $env:WBS_RUNNER_REBOOT_REQUIRED
try {
	Invoke-SetupNative 'Invoke-SetupFakeExit' @('3010') @(0, 3010)
	Assert-SetupTest ($env:WBS_RUNNER_REBOOT_REQUIRED -eq '1') 'Reboot-required is remembered'
} finally { $env:WBS_RUNNER_REBOOT_REQUIRED = $savedReboot }
& {
	$script:downloads = 0
	function Invoke-WebRequest {
		param([switch]$UseBasicParsing, $Uri, $OutFile, $TimeoutSec)
		$script:downloads++
		[IO.File]::WriteAllText($OutFile, 'verified archive')
	}
	function Start-Sleep { param($Seconds) }
	$testFile = Join-Path ([IO.Path]::GetTempPath()) ([Guid]::NewGuid().ToString('N'))
	try {
		[IO.File]::WriteAllText($testFile, 'verified archive')
		$hash = (Get-FileHash -LiteralPath $testFile -Algorithm SHA256).Hash.ToLowerInvariant()
		Get-SetupDownload 'https://example.invalid/tools.zip' $testFile $hash
		Assert-SetupTest ($script:downloads -eq 1) 'Verified download completes once'
		Assert-SetupThrows { Get-SetupDownload 'https://example.invalid/tools.zip' $testFile ('0' * 64) } 'checksum'
		Assert-SetupTest ($script:downloads -eq 4) 'Corrupted downloads have bounded retries'
		Assert-SetupTest (-not (Test-Path -LiteralPath $testFile)) 'Corrupted download is deleted'
		Assert-SetupThrows { Get-SetupDownload 'https://example.invalid/tools.zip' $testFile '' } 'SHA256'
		Assert-SetupTest ($script:downloads -eq 4) 'Missing checksum fails before network'
	} finally { Remove-Item -LiteralPath $testFile -Force -ErrorAction SilentlyContinue }
}
& { . (Join-Path $PSScriptRoot 'windows-winget.test.ps1') }
& { . (Join-Path $PSScriptRoot 'windows-hypervisor.test.ps1') }
& { . (Join-Path $PSScriptRoot 'windows-entry.test.ps1') }
& { . (Join-Path $PSScriptRoot 'windows-formatter.test.ps1') }
& { . (Join-Path $PSScriptRoot 'windows-ci-tools.test.ps1') }
Write-Host 'Windows bootstrap checks passed.'
