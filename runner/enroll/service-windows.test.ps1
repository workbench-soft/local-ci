# Native ACL checks run on Windows; scheduler operations always use doubles.
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'service-windows-access.ps1')
. (Join-Path $PSScriptRoot 'service-windows-task.ps1')
function Assert-ServiceTest([bool]$Condition, [string]$Message) {
  if (-not $Condition) { throw "Assertion failed: $Message" }
}
function Assert-ServiceThrows([scriptblock]$Action, [string]$Pattern) {
  try { & $Action } catch {
    Assert-ServiceTest ($_.Exception.Message -match $Pattern) "Expected $Pattern; got $_"
    return
  }
  throw "Expected error matching $Pattern"
}
foreach ($file in Get-ChildItem -LiteralPath $PSScriptRoot -Filter '*.ps1') {
  $errors = $null
  [void][Management.Automation.Language.Parser]::ParseFile($file.FullName, [ref]$null, [ref]$errors)
  Assert-ServiceTest ($errors.Count -eq 0) "$($file.Name) parses: $errors"
  Assert-ServiceTest ((Get-Content -LiteralPath $file.FullName).Count -le 100) "$($file.Name) stays at most 100 lines"
}
& { . (Join-Path $PSScriptRoot 'service-windows-task.test.ps1') }
& { . (Join-Path $PSScriptRoot 'service-windows-access.test.ps1') }
& { . (Join-Path $PSScriptRoot '..\..\windows\clean-ci.test.ps1') }
Write-Host 'Windows service checks passed.'
