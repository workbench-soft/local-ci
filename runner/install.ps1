# Registers this PC as self-hosted GitHub Actions runners for the org and
# starts each at boot. A runner takes one job at a time, so RUNNER_COUNT runners
# build that many jobs at once. Running it again keeps the registrations,
# removes the runners above the count and rewrites the start files and the boot
# tasks. runner/install.sh is the Mac version.
# Each admin run writes its output to ~/actions-runner/install.log.
param(
	# The admin window and the count task pass it, so the window stays open on an error.
	[switch]$PauseOnError
)
$ErrorActionPreference = 'Stop'
# Windows PowerShell redraws a progress bar per chunk, which made downloads 10 times slower.
$ProgressPreference = 'SilentlyContinue'
trap {
	Write-Host "`n$($_.InvocationInfo.PositionMessage)`n$_" -ForegroundColor Red
	if ($PauseOnError) { Read-Host 'Press Enter to close' | Out-Null }
	break
}
. (Join-Path $PSScriptRoot '..\windows\boot-task.ps1')
. (Join-Path $PSScriptRoot 'restart-when-idle.ps1')

if (-not (Test-IsAdmin)) { exit (Start-AsAdmin $PSCommandPath @('-PauseOnError')) }

$logFile = Join-Path $HOME 'actions-runner\install.log'
New-Item -ItemType Directory -Force -Path (Split-Path $logFile) | Out-Null
# A run that is still going holds the log open, often while it waits for a runner's job.
try { Start-Transcript -LiteralPath $logFile | Out-Null } catch { throw "Another runner\install.ps1 is running and holds $logFile. Let it finish in its own window, or close that window, then run this again." }

# The parts below find these files through $runnerRoot, since $PSScriptRoot is their own folder.
$runnerRoot = $PSScriptRoot
$installScript = $PSCommandPath
. (Join-Path $PSScriptRoot 'setup\runner-paths.ps1')
. (Join-Path $PSScriptRoot 'setup\runner-settings.ps1')
. (Join-Path $PSScriptRoot 'setup\runner-registration.ps1')
. (Join-Path $PSScriptRoot 'setup\runner-start.ps1')
. (Join-Path $PSScriptRoot 'setup\runner-android.ps1')
. (Join-Path $PSScriptRoot 'setup\ci-tools.ps1')
. (Join-Path $PSScriptRoot 'setup\windows-formatter.ps1')
. (Join-Path $PSScriptRoot 'archive.ps1')
. (Join-Path $PSScriptRoot 'job-environment.ps1')

New-Item -ItemType Directory -Force -Path (Split-Path $countFile) | Out-Null
Set-Content -LiteralPath $countFile -Encoding ascii -Value $count
Write-Step "Setting up $count runners"
$repairFormatter = Test-RunnerFormatterRepairSafe (Join-Path $HOME 'actions-runner')
$runners = 1..$count | ForEach-Object { Get-Runner $_ }
. (Join-Path $PSScriptRoot 'setup\runner-fleet.ps1')

Write-Step 'Adding the runner folders and the package caches to the Defender exclusions'; & (Join-Path $PSScriptRoot '..\windows\defender-exclusions.ps1'); & (Join-Path $PSScriptRoot 'symlink-evaluation.ps1'); & (Join-Path $PSScriptRoot 'execution-policy.ps1')
Write-Step 'Keeping the PC awake on mains power, so the runners stay online at night'; & (Join-Path $PSScriptRoot 'stay-awake.ps1')

# The SDK parts the org's Android apps build with. Add one here and run the script again.
$androidPackages = 'ndk;27.1.12297006', 'platforms;android-36', 'platforms;android-37.0', 'build-tools;35.0.0', 'build-tools;36.0.0', 'build-tools;37.0.0'

# node_modules and the .open-next cache hold paths over 260 characters.
Write-Step 'Turning on long paths for git and Windows'
git config --global core.longpaths true
try {
	Set-ItemProperty -Path 'HKLM:\SYSTEM\CurrentControlSet\Control\FileSystem' -Name LongPathsEnabled -Value 1 -Type DWord -ErrorAction Stop
} catch {
	Write-Host "Windows long paths need an admin run: $($_.Exception.Message)"
}

Write-Step "Installing the Android SDK parts the apps build with, in $androidHome"
Copy-AndroidSdk
Set-MiseAndroidHome
Install-AndroidSdk

Write-Step "Installing the CI tools of runner/mise-ci.toml in $miseData"
Invoke-WithCiToolsLock { Install-CiMise }

# A copy outside this clone, as with the clean hook below.
$ghRetryDir = Join-Path $HOME 'actions-runner\bin'
New-Item -ItemType Directory -Force -Path $ghRetryDir | Out-Null
Copy-Item -Force -LiteralPath (Join-Path $PSScriptRoot 'gh') -Destination $ghRetryDir
$toolDirs = Get-ToolDirs
. (Join-Path $PSScriptRoot 'setup\runner-cache.ps1')
# A copy outside this clone, so a move of the repo keeps the hook path in .env valid.
$cleanHook = Join-Path $HOME 'actions-runner\hooks\clean-work-windows.sh'
New-Item -ItemType Directory -Force -Path (Split-Path $cleanHook) | Out-Null
Copy-Item -Force -LiteralPath (Join-Path $PSScriptRoot 'clean-work.ps1'), (Join-Path $PSScriptRoot 'job-priority.ps1'), (Join-Path $PSScriptRoot 'clean-work-windows.sh'), (Join-Path $PSScriptRoot 'pnpm-junctions.cjs') -Destination (Split-Path $cleanHook)
Write-Step 'Starting Runner.Listener and Runner.Worker at above normal priority'
Set-RunnerPriority
foreach ($runner in $runners) {
	Write-Step "Writing start.cmd, .path and the job variables for $($runner.Name), and starting it at boot"
	Write-RunnerEnvironment $runner.Dir $toolDirs $toolCache ($runner.Labels -match '(^|,)heavy(,|$)')
	Start-Runner $runner
}

Write-Step "Registering the task the status page starts to change the count"
Register-CountTask

Stop-Transcript | Out-Null
