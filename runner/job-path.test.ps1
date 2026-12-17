# Run with Windows PowerShell 5.1: checks the PATH that runner/job-environment.ps1 writes to each runner's .path.
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'job-path.ps1')
function Assert-JobPath([bool]$Condition, [string]$Message) {
	if (-not $Condition) { throw "Assertion failed: $Message" }
}

$tools = 'C:\Users\ci\actions-runner\bin', 'C:\Program Files\Git\bin', 'C:\ci\_mise\bin', 'C:\ci\_mise\shims'
$machine = 'C:\Windows\system32', '', 'C:\Program Files\Git\bin'
$user = 'C:\Users\ci\AppData\Local\Microsoft\WinGet\Links', 'C:\Users\ci\AppData\Local\mise\shims', 'C:\Users\ci\AppData\Local\mise\shims\', 'C:\Users\ci\.local\bin'
$dirs = (Get-JobPath $tools $machine $user) -split ';'

Assert-JobPath ($dirs -contains 'C:\ci\_mise\shims') 'The jobs keep their own mise shims'
Assert-JobPath (-not ($dirs -match '\\AppData\\Local\\mise\\shims')) "The PC's mise shims leave the job PATH: $($dirs -join ';')"
Assert-JobPath ($dirs[0] -eq $tools[0] -and $dirs[3] -eq 'C:\ci\_mise\shims') 'The tool folders come first, in order'
Assert-JobPath (@($dirs | Where-Object { $_ -eq 'C:\Program Files\Git\bin' }).Count -eq 1) 'Each folder appears once'
Assert-JobPath (-not ($dirs -contains '')) 'Empty entries go'
Assert-JobPath ($dirs[-1] -eq 'C:\Users\ci\.local\bin') 'The other User PATH folders stay'
Write-Host 'job-path tests passed'
