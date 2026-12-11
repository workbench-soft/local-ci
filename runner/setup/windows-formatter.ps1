# Probe the same mise-managed formatter used by Lumiere and other CI jobs.
function Test-RunnerFormatterRepairSafe([string]$StateRoot) {
	if (Get-Process -Name 'Runner.Listener', 'Runner.Worker' -ErrorAction SilentlyContinue) { return $false }
	if (-not (Test-Path -LiteralPath $StateRoot)) { return $true }
	foreach ($directory in Get-ChildItem -LiteralPath $StateRoot -Directory) {
		if (Test-Path -LiteralPath (Join-Path $directory.FullName '.runner')) { return $false }
	}
	return $true
}

function Invoke-RunnerFormatterCommand([string]$MiseExecutable, [string[]]$Arguments) {
	& $MiseExecutable @Arguments | Out-Host
	if ($LASTEXITCODE -ne 0) { throw "mise $($Arguments -join ' ') failed (exit $LASTEXITCODE)." }
}

function Test-RunnerFormatter([string]$MiseExecutable, [string]$Tool, [string]$Fixture) {
	$original = "const   runnerReady=true`n"
	[IO.File]::WriteAllText($Fixture, $original)
	Invoke-RunnerFormatterCommand $MiseExecutable @('exec', $Tool, '--', 'oxfmt', $Fixture)
	if ([IO.File]::ReadAllText($Fixture) -eq $original) { throw 'oxfmt did not format the runner probe.' }
	Invoke-RunnerFormatterCommand $MiseExecutable @('exec', $Tool, '--', 'oxfmt', '--check', $Fixture)
}

function Confirm-RunnerFormatter([string]$MiseExecutable, [switch]$AllowRepair) {
	# Known failing CI version; repo-specific pins still take precedence in jobs.
	$tool = 'npm:oxfmt@0.75.0'
	$directory = Join-Path ([IO.Path]::GetTempPath()) ("wbs-formatter-" + [Guid]::NewGuid().ToString('N'))
	New-Item -ItemType Directory -Path $directory | Out-Null
	$fixture = Join-Path $directory 'probe.ts'
	try {
		try {
			Invoke-RunnerFormatterCommand $MiseExecutable @('install', '--yes', $tool)
			Test-RunnerFormatter $MiseExecutable $tool $fixture
		} catch {
			if (-not $AllowRepair) {
				throw "CI formatter is not usable: $_ Existing runner registrations may use this cache; refusing to replace a shared tool automatically."
			}
			Write-Warning "CI formatter failed its smoke test; reinstalling $tool once: $_"
			Invoke-RunnerFormatterCommand $MiseExecutable @('install', '--force', '--yes', $tool)
			Test-RunnerFormatter $MiseExecutable $tool $fixture
		}
		Write-Host 'CI formatter passed a real format and check.'
	} finally {
		Remove-Item -LiteralPath $directory -Recurse -Force -ErrorAction SilentlyContinue
	}
}
