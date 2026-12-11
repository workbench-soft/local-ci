# No package installs or shared runner state are touched by these tests.
. (Join-Path $PSScriptRoot 'windows-formatter.ps1')
$script:formatterCalls = @()
$script:formatterFailures = 0
$script:fixturePath = ''
function Invoke-RunnerFormatterCommand([string]$MiseExecutable, [string[]]$Arguments) {
	$script:formatterCalls += ($Arguments -join ' ')
	if ($Arguments[0] -ne 'exec') { return }
	$script:fixturePath = $Arguments[-1]
	Assert-SetupTest (Test-Path -LiteralPath $script:fixturePath) 'The probe uses a real temporary file'
	if ($script:formatterFailures -gt 0) {
		$script:formatterFailures--
		throw 'Cannot find package tinypool'
	}
	if ($Arguments -notcontains '--check') {
		[IO.File]::WriteAllText($script:fixturePath, 'const runnerReady = true;')
	}
}
Confirm-RunnerFormatter 'fake-mise' -AllowRepair
Assert-SetupTest ($script:formatterCalls.Count -eq 3) 'Healthy formatter is installed, run and checked once'
Assert-SetupTest (-not (Test-Path -LiteralPath $script:fixturePath)) 'Healthy probe is cleaned'
$script:formatterCalls = @()
$script:formatterFailures = 1
Confirm-RunnerFormatter 'fake-mise' -AllowRepair
Assert-SetupTest (@($script:formatterCalls | Where-Object { $_ -match '^install --force ' }).Count -eq 1) 'Missing runtime dependency triggers exactly one reinstall'
Assert-SetupTest ($script:formatterCalls[-1] -match 'oxfmt --check') 'Repair must pass the real check'
$script:formatterCalls = @()
$script:formatterFailures = 2
Assert-SetupThrows { Confirm-RunnerFormatter 'fake-mise' -AllowRepair } 'tinypool'
Assert-SetupTest (@($script:formatterCalls | Where-Object { $_ -match '^install --force ' }).Count -eq 1) 'Persistent failure does not loop'
Assert-SetupTest (-not (Test-Path -LiteralPath $script:fixturePath)) 'Failed probe is cleaned'
$script:formatterCalls = @()
$script:formatterFailures = 1
Assert-SetupThrows { Confirm-RunnerFormatter 'fake-mise' } 'refusing to replace'
Assert-SetupTest (@($script:formatterCalls | Where-Object { $_ -match '^install --force ' }).Count -eq 0) 'Registered machines are not repaired in place'

& {
	function Get-Process { param($Name, $ErrorAction) }
	$state = Join-Path ([IO.Path]::GetTempPath()) ([Guid]::NewGuid().ToString('N'))
	try {
		New-Item -ItemType Directory -Path $state | Out-Null
		Assert-SetupTest (Test-RunnerFormatterRepairSafe $state) 'Fresh runner permits repair'
		$registered = Join-Path $state 'existing-runner'
		New-Item -ItemType Directory -Path $registered | Out-Null
		New-Item -ItemType File -Path (Join-Path $registered '.runner') | Out-Null
		Assert-SetupTest (-not (Test-RunnerFormatterRepairSafe $state)) 'Registered runner prevents repair'
	} finally { Remove-Item -LiteralPath $state -Recurse -Force }
}
