# One-command Windows runner setup. Run in Windows PowerShell 5.1 or newer.
param([string]$ExpectedUserSid = '', [switch]$Help)
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
if ($Help) {
	Write-Host 'Workbench runner: Windows 10/11 x64, 35 GB free, an administrator account.'
	Write-Host 'Installs CI tools, then opens GitHub sign-in for active workbench-soft members.'
	Write-Host 'Windows may ask for administrator approval. Re-running resumes installed tools.'
	return
}
function Invoke-WorkbenchSetupStage([string]$Source) {
	$env:WBS_RUNNER_SOURCE = $Source
	$shell = Join-Path ([Environment]::GetFolderPath('System')) 'WindowsPowerShell\v1.0\powershell.exe'
	& $shell -NoProfile -ExecutionPolicy Bypass -File (Join-Path $Source 'runner\setup\windows-main.ps1')
	if ($LASTEXITCODE -ne 0) { throw "Runner setup did not finish (exit $LASTEXITCODE). Resolve the error above and run setup again." }
}
if ([Environment]::OSVersion.Platform -ne 'Win32NT') { throw 'Use setup-runner.sh on a Mac.' }
$architecture = if ($env:PROCESSOR_ARCHITEW6432) { $env:PROCESSOR_ARCHITEW6432 } else { $env:PROCESSOR_ARCHITECTURE }
if ($architecture -ne 'AMD64') { throw 'The Windows CI toolchain currently requires an x64 PC. Windows ARM64 is not supported.' }
if (-not [Environment]::Is64BitProcess) { throw 'Open 64-bit Windows PowerShell and paste the command again.' }
if ([Environment]::OSVersion.Version.Build -lt 19041) { throw 'Update to Windows 10 build 19041 or newer, then run setup again.' }
$identity = [Security.Principal.WindowsIdentity]::GetCurrent()
if ($ExpectedUserSid -and $ExpectedUserSid -ne $identity.User.Value) {
	throw 'Approve UAC using this Windows account. Setup cannot enroll a different administrator account.'
}
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
Write-Host "`n==> Checking Workbench enrollment availability"
try { $health = Invoke-RestMethod -Uri 'https://runners.workbench-soft.com/health' -TimeoutSec 20 } catch {
	throw 'Cannot reach Workbench enrollment. Check your connection and retry. No tools have been installed.'
}
if ($health.ready -isnot [bool] -or -not $health.ready) { throw 'Workbench enrollment needs its one-time organization setup. See https://workbench-soft.com/runners/.' }
$source = $PSScriptRoot
if (-not $source -or -not (Test-Path -LiteralPath (Join-Path $source 'runner\setup\windows-main.ps1'))) {
	Write-Host "`n==> Downloading the Workbench installer"
	$headers = @{ 'User-Agent' = 'workbench-runner-setup'; Accept = 'application/vnd.github+json' }
	$commit = Invoke-RestMethod -Headers $headers -Uri 'https://api.github.com/repos/workbench-soft/local-ci/commits/main' -TimeoutSec 30
	$revision = [string]$commit.sha
	if ($revision -notmatch '^[a-f0-9]{40}$') { throw 'GitHub returned an invalid installer revision.' }
	$cache = Join-Path $HOME 'actions-runner\setup'
	$source = Join-Path $cache $revision
	New-Item -ItemType Directory -Force -Path $cache | Out-Null
	if ((Get-Item -LiteralPath $cache -Force).Attributes -band [IO.FileAttributes]::ReparsePoint) { throw 'The setup cache must not be a junction or symbolic link.' }
	$cacheAcl = [Security.AccessControl.DirectorySecurity]::new()
	$cacheAcl.SetAccessRuleProtection($true, $false)
	$cacheAcl.SetOwner($identity.User)
	foreach ($sid in $identity.User.Value, 'S-1-5-18', 'S-1-5-32-544') {
		$identifier = [Security.Principal.SecurityIdentifier]::new($sid)
		$rule = [Security.AccessControl.FileSystemAccessRule]::new($identifier, 'FullControl', 'ContainerInherit,ObjectInherit', 'None', 'Allow')
		[void]$cacheAcl.AddAccessRule($rule)
	}
	Set-Acl -LiteralPath $cache -AclObject $cacheAcl
	if (-not (Test-Path -LiteralPath $source)) {
		$stage = Join-Path $cache ([Guid]::NewGuid().ToString('N'))
		$archive = "$stage.zip"
		try {
			Invoke-WebRequest -UseBasicParsing -Uri "https://github.com/workbench-soft/local-ci/archive/$revision.zip" -OutFile $archive -TimeoutSec 300
			Expand-Archive -LiteralPath $archive -DestinationPath $stage
			$unpacked = Join-Path $stage "local-ci-$revision"
			if (-not (Test-Path -LiteralPath (Join-Path $unpacked 'runner\setup\windows-main.ps1'))) { throw 'The installer archive is incomplete.' }
			Move-Item -LiteralPath $unpacked -Destination $source
		} finally {
			Remove-Item -LiteralPath $archive -Force -ErrorAction SilentlyContinue
			Remove-Item -LiteralPath $stage -Recurse -Force -ErrorAction SilentlyContinue
		}
	}
}
$principal = [Security.Principal.WindowsPrincipal]::new($identity)
if (-not $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
	Write-Host "`n==> Approve the Windows administrator prompt to install the CI toolchain"
	$arguments = @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', "`"$(Join-Path $source 'setup-runner.ps1')`"", '-ExpectedUserSid', $identity.User.Value)
	try { $process = Start-Process powershell.exe -Verb RunAs -ArgumentList $arguments -Wait -PassThru } catch {
		throw 'Windows administrator approval was cancelled. Paste the command again when ready.'
	}
	if ($process.ExitCode -ne 0) { throw 'Runner setup did not finish. Correct the error in the setup window, then paste the same command again.' }
	Write-Host "`nWorkbench runner setup completed. You can close this terminal."
	return
}
try { Invoke-WorkbenchSetupStage $source } catch {
	if (-not $ExpectedUserSid) { throw }
	Write-Host "`n$($_.Exception.Message)" -ForegroundColor Red
	Read-Host 'Press Enter to close this setup window' | Out-Null
	exit 1
}
