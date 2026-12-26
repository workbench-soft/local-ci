# A lock of its own name keeps the CI jobs of this PC out of the test.
. (Join-Path $PSScriptRoot 'ci-tools-lock.ps1')
$name = "Local\wbs-test-$([Guid]::NewGuid())"
$lockFile = Join-Path $PSScriptRoot 'ci-tools-lock.ps1'
$ready = Join-Path ([IO.Path]::GetTempPath()) ([Guid]::NewGuid().ToString('N'))
$hold = ". '$lockFile'; Invoke-WithCiToolsLock { Set-Content -LiteralPath '$ready' -Value 1; Start-Sleep 60 } '$name'"
$holder = Start-Process powershell -PassThru -WindowStyle Hidden -ArgumentList '-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', $hold
try {
	for ($i = 0; $i -lt 150 -and -not (Test-Path -LiteralPath $ready); $i++) { Start-Sleep -Milliseconds 200 }
	Assert-SetupTest (Test-Path -LiteralPath $ready) 'Another process holds the lock'
	$script:ran = 0
	Invoke-WithCiToolsLock { $script:ran++ } $name 0.5
	Assert-SetupTest ($script:ran -eq 0) 'The runner install leaves the tools alone while a job holds the lock'
	Stop-Process -Id $holder.Id -Force
	Invoke-WithCiToolsLock { $script:ran++ } $name 20
	Assert-SetupTest ($script:ran -eq 1) 'The install goes on after the job ends'
	Assert-SetupThrows { Invoke-WithCiToolsLock { throw 'mise failed' } $name 5 } 'mise failed'
	Invoke-WithCiToolsLock { $script:ran++ } $name 5
	Assert-SetupTest ($script:ran -eq 2) 'An error in the install frees the lock'
	# An elevated owner without these rules shuts out each job, since a job runs with fewer rights.
	$rules = Invoke-WithCiToolsLock { [Threading.Mutex]::OpenExisting($name, 'ReadPermissions').GetAccessControl().GetAccessRules($true, $false, [Security.Principal.SecurityIdentifier]) } $name 5
	$jobs = @($rules | Where-Object { "$($_.IdentityReference)" -eq 'S-1-5-11' -and $_.MutexRights.HasFlag([Security.AccessControl.MutexRights]'Modify, Synchronize') })
	Assert-SetupTest ($jobs.Count -eq 1) 'A job of another account or with fewer rights can take the lock'
} finally {
	Stop-Process -Id $holder.Id -Force -ErrorAction SilentlyContinue
	Remove-Item -LiteralPath $ready -Force -ErrorAction SilentlyContinue
}
$installer = Get-Content -Raw -LiteralPath (Join-Path $PSScriptRoot '..\install.ps1')
Assert-SetupTest ($installer.Contains('Invoke-WithCiToolsLock { Install-CiMise }')) 'The runner install takes the lock'
