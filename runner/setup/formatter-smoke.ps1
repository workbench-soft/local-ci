# Native smoke runs only in the isolated GitHub-hosted Windows bootstrap job.
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'windows-formatter.ps1')
$mise = (Get-Command mise.exe -CommandType Application -ErrorAction Stop).Source
$root = Join-Path $env:RUNNER_TEMP ('wbs-formatter-smoke-' + [Guid]::NewGuid().ToString('N'))
if ($env:GITHUB_ACTIONS -ne 'true' -or $env:RUNNER_ENVIRONMENT -ne 'github-hosted') {
	throw 'The real formatter smoke must use an isolated GitHub-hosted runner.'
}
New-Item -ItemType Directory -Path $root | Out-Null
try {
	$env:MISE_DATA_DIR = Join-Path $root 'data'
	$env:MISE_CACHE_DIR = Join-Path $root 'cache'
	$env:MISE_STATE_DIR = Join-Path $root 'state'
	$env:MISE_SHIMS_DIR = Join-Path $root 'shims'
	$env:MISE_GLOBAL_CONFIG_FILE = Join-Path $root 'config.toml'
	[IO.File]::WriteAllText($env:MISE_GLOBAL_CONFIG_FILE, "[tools]" + [Environment]::NewLine + 'node = "22"')
	Push-Location $root
	try {
		Invoke-RunnerFormatterCommand $mise @('trust', '--quiet', $env:MISE_GLOBAL_CONFIG_FILE)
		Invoke-RunnerFormatterCommand $mise @('install', '--yes', 'node@22')
		Confirm-RunnerFormatter $mise -AllowRepair
		# A second provisioning pass must work with an already-installed tool.
		Confirm-RunnerFormatter $mise -AllowRepair
	} finally { Pop-Location }
} finally {
	Remove-Item -LiteralPath $root -Recurse -Force -ErrorAction SilentlyContinue
}
