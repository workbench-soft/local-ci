# The settings of runner/install.ps1. It runs this file in its own scope, so each name below is set there.

$org = if ($env:RUNNER_ORG) { $env:RUNNER_ORG } else { 'workbench-soft' }
# The status page writes the count it wants to this file, and the script saves the count it used there.
$countFile = Join-Path $HOME 'actions-runner\runner-count'
$count = if ($env:RUNNER_COUNT) { [int]$env:RUNNER_COUNT } elseif (Test-Path -LiteralPath $countFile) { [int](Get-Content -LiteralPath $countFile -TotalCount 1) } else { 4 }
if ($count -lt 1) { throw 'RUNNER_COUNT must be 1 or more' }
# The status page starts this task to apply a new count.
$countTask = "GitHub Actions runner count ($org)"
# local marks the machine you develop on, Mac or Windows. Workflows ask for it.
$labels = 'Windows,X64,local'
# heavy marks the runners that take a Gradle, Cargo or Tauri build. 8 such builds at once
# starved the PC: a release took 50 minutes where it takes 10 alone. Light jobs run on every runner.
# The update task runs this script without the variable, so runner-heavy-count keeps the pick across installs.
$heavyFile = Join-Path $HOME 'actions-runner\runner-heavy-count'
$heavyCount = if ($env:RUNNER_HEAVY_COUNT) { [int]$env:RUNNER_HEAVY_COUNT } elseif (Test-Path -LiteralPath $heavyFile) { [int](Get-Content -LiteralPath $heavyFile -TotalCount 1) } else { 2 }
$heavyCount = [Math]::Min($heavyCount, $count)
$env:GH_PAGER = 'cat'

function Write-Step([string]$text) { Write-Host "`n==> $text" }

# The first runner keeps the folder, name and task it had before runners got numbers.
# Jobs check repos out here, a short root so deep node_modules paths stay under 260 characters.
$workRoot = if ($env:RUNNER_WORK_ROOT) { $env:RUNNER_WORK_ROOT } else { Join-Path $env:SystemDrive 'ci' }
# The jobs' own mise tools and global config, apart from the PC's. See runner/mise-ci.toml.
$miseData = Join-Path $workRoot '_mise'

$miseCommand = Get-Command mise -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1
if (-not $miseCommand) { throw 'mise is not installed. Run install.ps1 at the root of local-ci first.' }
$misePath = Resolve-LinkTarget $miseCommand.Source
function mise { & $misePath @args }

# The SDK sits outside AppData. Claude Desktop is a packaged app, so a tool it
# runs writes %LOCALAPPDATA% into its own LocalCache folder. An SDK part
# installed from there is invisible to the runners, which start from a boot task.
$androidHome = if ($env:ANDROID_HOME -and $env:ANDROID_HOME -notlike "$env:LOCALAPPDATA\*") { $env:ANDROID_HOME } else { Join-Path $env:SystemDrive 'Android\Sdk' }
