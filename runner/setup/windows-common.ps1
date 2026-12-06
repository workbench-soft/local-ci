# Shared helpers, also loaded by the installer tests without running an install.
function Write-SetupStep([string]$Message) { Write-Host "`n==> $Message" }

function Invoke-SetupNative([string]$File, [string[]]$Arguments, [int[]]$SuccessCodes = @(0)) {
	& $File @Arguments | Out-Host
	$code = $LASTEXITCODE
	if ($SuccessCodes -notcontains $code) { throw "$File failed (exit $code). Resolve the error above and run setup again." }
	if ($code -eq 3010) { $env:WBS_RUNNER_REBOOT_REQUIRED = '1' }
}

function Get-SetupNativeOutput([string]$File, [string[]]$Arguments) {
	$output = & $File @Arguments | Out-String
	if ($LASTEXITCODE -ne 0) { throw "$File failed (exit $LASTEXITCODE)." }
	return $output.Trim()
}

function Update-SetupPath {
	$paths = @([Environment]::GetEnvironmentVariable('Path', 'Machine'), [Environment]::GetEnvironmentVariable('Path', 'User'))
	$paths += (Join-Path $env:LOCALAPPDATA 'Microsoft\WinGet\Links'), (Join-Path $HOME '.local\bin')
	$env:Path = ($paths | Where-Object { $_ }) -join ';'
}

function Get-SetupDownload([string]$Uri, [string]$Destination, [string]$Sha256) {
	if ($Sha256 -notmatch '^[a-f0-9]{64}$') { throw 'A verified SHA256 is required for this download.' }
	for ($attempt = 1; $attempt -le 3; $attempt++) {
		try {
			Invoke-WebRequest -UseBasicParsing -Uri $Uri -OutFile $Destination -TimeoutSec 900
			if ((Get-FileHash -LiteralPath $Destination -Algorithm SHA256).Hash -ne $Sha256) {
				throw 'The download checksum did not match. The file will not be executed.'
			}
			return
		} catch {
			Remove-Item -LiteralPath $Destination -Force -ErrorAction SilentlyContinue
			if ($attempt -eq 3) { throw }
			Start-Sleep -Seconds (2 * $attempt)
		}
	}
}

function Get-SetupProfile([string]$Drive = $env:SystemDrive) {
	$disk = Get-PSDrive -Name $Drive.TrimEnd(':')
	if ($disk.Free -lt 8GB) { throw "Free at least 8 GB on $Drive, even for Lite, then retry." }
	if ($disk.Free -ge 35GB) { return 'full' }
	return 'lite'
}
function Assert-SetupSpace([string]$Drive = $env:SystemDrive) {
	if ((Get-SetupProfile $Drive) -ne 'full') { throw "Free at least 35 GB on $Drive for Full mode." }
}

function Initialize-SetupCacheDirectory([string]$Path) {
	if (Test-Path -LiteralPath $Path -PathType Container) { return }
	New-Item -ItemType Directory -Force -Path $Path | Out-Null
	$operator = [Security.Principal.WindowsIdentity]::GetCurrent().User
	$acl = [Security.AccessControl.DirectorySecurity]::new()
	$acl.SetAccessRuleProtection($true, $false)
	$acl.SetOwner($operator)
	foreach ($sid in $operator.Value, 'S-1-5-18', 'S-1-5-32-544') {
		$rule = [Security.AccessControl.FileSystemAccessRule]::new([Security.Principal.SecurityIdentifier]::new($sid), 'FullControl', 'ContainerInherit,ObjectInherit', 'None', 'Allow')
		[void]$acl.AddAccessRule($rule)
	}
	Set-Acl -LiteralPath $Path -AclObject $acl
}

function Get-SetupRestartHint([string]$StateRoot) {
  $saved = Join-Path $StateRoot 'member-runner\.runner'
  if (Test-Path -LiteralPath $saved) { return 'Existing runner registration is preserved.' }
  return 'Registration has not started yet.'
}
