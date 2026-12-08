# Dot-sourced by install.ps1: the step header, the PATH sync and the file helpers.
function Write-Step([string]$text) { Write-Host "`n==> $text" }

# Without a console (piped, CI) every question gets a no.
function Confirm-Choice([string]$question) {
	if ([Console]::IsInputRedirected) { return $false }
	return (Read-Host "$question [y/N]") -match '^(y|yes)$'
}

# winget writes PATH to the registry, while this session holds the old copy.
function Sync-SessionPath {
	$env:Path = [Environment]::GetEnvironmentVariable('Path', 'Machine') + ';' + [Environment]::GetEnvironmentVariable('Path', 'User')
}

function Add-LineOnce([string]$file, [string]$line) {
	New-Item -ItemType Directory -Force -Path (Split-Path $file) | Out-Null
	$text = if (Test-Path -LiteralPath $file) { Get-Content -Raw -LiteralPath $file } else { '' }
	if ($text -notlike "*$line*") { Add-Content -LiteralPath $file -Value $line }
}

function Add-ToUserPath([string]$dir) {
	$userPath = [Environment]::GetEnvironmentVariable('Path', 'User')
	if (($userPath -split ';') -notcontains $dir) {
		[Environment]::SetEnvironmentVariable('Path', "$dir;$userPath", 'User')
	}
}

function Copy-IfMissing([string]$from, [string]$to, [string]$step) {
	if (Test-Path -LiteralPath $to) { return }
	Write-Step $step
	New-Item -ItemType Directory -Force -Path (Split-Path $to) | Out-Null
	Copy-Item $from $to
}
