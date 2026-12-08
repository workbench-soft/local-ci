# Helpers for runner\install.ps1 and dashboard\install.ps1, which both start a
# program at boot through a scheduled task, and for the install lock of
# windows\update.ps1 and windows\start.ps1. It also carries the gh login into
# an elevated window and waits out an empty GitHub API quota. Dot-source this file.

# Registering a task that starts at boot without a stored password takes admin rights.
function Test-IsAdmin {
	$principal = [Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()
	return $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
}

# An elevated window can't read the gh login from the Windows credential store,
# so Start-AsAdmin leaves the token here, encrypted for this Windows user, and
# the elevated script takes it into GH_TOKEN and deletes the file at once.
$script:ghTokenHandoff = Join-Path $HOME '.local-ci\gh-token.dpapi'

function Save-GhTokenForAdmin {
	if ($env:GH_TOKEN) { $token = $env:GH_TOKEN } else {
		# Windows PowerShell turns gh's stderr into an error, and Stop would throw it.
		$token = try { gh auth token 2>$null } catch { $null }
	}
	if (-not $token) { return }
	New-Item -ItemType Directory -Force -Path (Split-Path $script:ghTokenHandoff) | Out-Null
	ConvertTo-SecureString -String $token -AsPlainText -Force | ConvertFrom-SecureString | Set-Content -LiteralPath $script:ghTokenHandoff -Encoding ascii
	icacls $script:ghTokenHandoff /inheritance:r /grant:r "$($env:USERDOMAIN)\$($env:USERNAME):F" | Out-Null
}

function Import-GhTokenForAdmin {
	if (-not (Test-Path -LiteralPath $script:ghTokenHandoff)) { return }
	try {
		$secure = Get-Content -LiteralPath $script:ghTokenHandoff | ConvertTo-SecureString
		$env:GH_TOKEN = [Net.NetworkCredential]::new('', $secure).Password
	} finally { Remove-Item -LiteralPath $script:ghTokenHandoff -Force -ErrorAction SilentlyContinue }
}

# Runs the script again in an elevated window, waits for it and returns its exit code.
# A dismissed prompt asks again twice, then returns 1223, the Windows code for a cancel.
function Start-AsAdmin([string]$scriptPath, [string[]]$scriptArgs = @()) {
	Save-GhTokenForAdmin
	try {
		foreach ($try in 1..3) {
			Write-Host 'Asking Windows for admin rights in a new window. Click Yes on the prompt.' -ForegroundColor Yellow
			try {
				$elevated = Start-Process powershell -Verb RunAs -Wait -PassThru -ArgumentList (@('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', "`"$scriptPath`"") + $scriptArgs)
				return $elevated.ExitCode
			} catch { Write-Warning "The admin prompt was dismissed ($try of 3)." }
		}
		return 1223
	} finally { Remove-Item -LiteralPath $script:ghTokenHandoff -Force -ErrorAction SilentlyContinue }
}

# The GitHub API allows 5000 calls an hour per login, and a full restore or a
# busy status page can spend them. This waits for the reset, at most an hour,
# when fewer than $minimum calls are left, so the next step doesn't fail on a 403.
function Wait-GitHubQuota([int]$minimum = 200) {
	$core = try { gh api rate_limit --jq .resources.core 2>$null | ConvertFrom-Json } catch { $null }
	if (-not $core -or $core.remaining -ge $minimum) { return }
	$reset = [DateTimeOffset]::FromUnixTimeSeconds([long]$core.reset).LocalDateTime
	$wait = [Math]::Min(3600, [Math]::Max(0, ($reset - (Get-Date)).TotalSeconds) + 15)
	Write-Host "GitHub API: $($core.remaining) calls left until $($reset.ToString('HH:mm')). Waiting $([int]($wait / 60)) min for the reset." -ForegroundColor Yellow
	Start-Sleep -Seconds $wait
}

# An elevated run started by Start-AsAdmin picks up the gh login here.
if (Test-IsAdmin) { Import-GhTokenForAdmin }

# A Windows service would run as NETWORK SERVICE, without the user's mise and
# ~/.gitconfig. This task runs as the user from boot, before anyone logs in, and
# again at logon. S4U stores no password, so the task can't read the Windows
# credential store. A task runs at priority 7 unless told otherwise, with low CPU,
# disk and memory priority, so a busy PC can keep it from starting. 4 is normal.
function Register-BootTask([string]$name, [string]$program, [string]$folder, [int]$priority = 7) {
	$user = "$env:USERDOMAIN\$env:USERNAME"
	$action = New-ScheduledTaskAction -Execute $program -WorkingDirectory $folder
	$triggers = @((New-ScheduledTaskTrigger -AtStartup), (New-ScheduledTaskTrigger -AtLogOn -User $user))
	$principal = New-ScheduledTaskPrincipal -UserId $user -LogonType S4U -RunLevel Limited
	$settings = New-ScheduledTaskSettingsSet -ExecutionTimeLimit ([TimeSpan]::Zero) -RestartCount 3 -RestartInterval (New-TimeSpan -Minutes 1) -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -MultipleInstances IgnoreNew -Priority $priority
	Register-ScheduledTask -TaskName $name -Action $action -Trigger $triggers -Principal $principal -Settings $settings -Force | Out-Null
	Start-ScheduledTask -TaskName $name
	Get-ScheduledTask -TaskName $name | Format-Table TaskName, State
}

# One install runs at a time. windows\update.ps1 and START.cmd hold this file
# open while they pull and install, and Windows closes it when the process ends.
# Returns $null when the file is busy and -Wait is off.
function Enter-InstallLock([switch]$Wait) {
	$path = Join-Path $HOME '.local-ci\install.lock'
	New-Item -ItemType Directory -Force -Path (Split-Path $path) | Out-Null
	$told = $false
	while ($true) {
		try { return [IO.File]::Open($path, 'OpenOrCreate', 'ReadWrite', 'None') } catch { if (-not $Wait) { return $null } }
		if (-not $told) { Write-Host 'Another install is running, so this one waits for it.'; $told = $true }
		Start-Sleep -Seconds 5
	}
}
