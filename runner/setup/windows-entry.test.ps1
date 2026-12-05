# Exercise the actual launcher in a Restricted PowerShell parent with a disposable setup stage.
if ([Environment]::OSVersion.Platform -ne 'Win32NT') {
	Write-Host 'Native execution-policy assertions are deferred to the Windows CI job.'
	return
}
$bootstrap = Join-Path $PSScriptRoot '..\..\setup-runner.ps1'
$ast = [Management.Automation.Language.Parser]::ParseFile($bootstrap, [ref]$null, [ref]$null)
$launcher = $ast.Find({ param($node)
	$node -is [Management.Automation.Language.FunctionDefinitionAst] -and $node.Name -eq 'Invoke-WorkbenchSetupStage'
}, $true).Extent.Text
Assert-SetupTest ([bool]$launcher) 'The real bootstrap stage launcher is available'
$fixture = Join-Path ([IO.Path]::GetTempPath()) ('runner policy ' + [Guid]::NewGuid().ToString('N'))
$stage = Join-Path $fixture 'runner\setup\windows-main.ps1'
$shell = Join-Path ([Environment]::GetFolderPath('System')) 'WindowsPowerShell\v1.0\powershell.exe'
try {
	New-Item -ItemType Directory -Path (Split-Path $stage) | Out-Null
	[IO.File]::WriteAllText($stage, @'
[IO.File]::WriteAllText((Join-Path $env:WBS_RUNNER_SOURCE 'child-policy.txt'), (Get-ExecutionPolicy -Scope Process).ToString())
[IO.File]::WriteAllText((Join-Path $env:WBS_RUNNER_SOURCE 'source.txt'), $env:WBS_RUNNER_SOURCE)
'@)
	$quotedFixture = $fixture.Replace("'", "''")
	$probe = $launcher + @"

try {
    Invoke-WorkbenchSetupStage '$quotedFixture'
    if ((Get-ExecutionPolicy -Scope Process) -ne 'Restricted') { throw 'Parent policy changed' }
    exit 0
} catch { Write-Output `$_.Exception.Message; exit 13 }
"@
	$encoded = [Convert]::ToBase64String([Text.Encoding]::Unicode.GetBytes($probe))
	$output = & $shell -NoProfile -NonInteractive -ExecutionPolicy Restricted -EncodedCommand $encoded | Out-String
	Assert-SetupTest ($LASTEXITCODE -eq 0) "A Restricted parent starts the stage: $output"
	Assert-SetupTest ((Get-Content -LiteralPath (Join-Path $fixture 'child-policy.txt')) -eq 'Bypass') 'Execution-policy bypass applies to the child process'
	Assert-SetupTest ((Get-Content -LiteralPath (Join-Path $fixture 'source.txt')) -eq $fixture) 'The pinned source is inherited by the setup stage'
	[IO.File]::WriteAllText($stage, 'exit 7')
	$output = & $shell -NoProfile -NonInteractive -ExecutionPolicy Restricted -EncodedCommand $encoded | Out-String
	Assert-SetupTest ($LASTEXITCODE -eq 13 -and $output -match 'exit 7') 'A failing native setup stage propagates its exit code'
} finally {
	Remove-Item -LiteralPath $fixture -Recurse -Force -ErrorAction SilentlyContinue
}
