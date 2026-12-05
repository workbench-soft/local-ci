# Called by the native Windows service suite; only disposable directories are changed.
. (Join-Path $PSScriptRoot 'clean-ci-folder.ps1')
foreach ($name in 'clean-ci.ps1', 'clean-ci-folder.ps1', 'clean-ci.test.ps1') {
	$errors = $null
	[void][Management.Automation.Language.Parser]::ParseFile((Join-Path $PSScriptRoot $name), [ref]$null, [ref]$errors)
	Assert-ServiceTest ($errors.Count -eq 0) "$name parses"
}
$temporary = Join-Path ([IO.Path]::GetTempPath()) ('clean-ci-test-' + [Guid]::NewGuid().ToString('N'))
$work = Join-Path $temporary 'member'
$trash = Join-Path $temporary 'trash'
$nativeWindows = [Environment]::OSVersion.Platform -eq 'Win32NT'
try {
	New-Item -ItemType Directory -Path $work, $trash | Out-Null
	if ($nativeWindows) {
		$operator = [Security.Principal.WindowsIdentity]::GetCurrent().User
		Protect-RunnerServiceDirectory $work $operator
		$expectedAcl = (Get-Acl -LiteralPath $work).Sddl
	} else {
		function Get-Acl { param($LiteralPath, $ErrorAction); return 'test ACL' }
		function Set-Acl { param($LiteralPath, $AclObject, $ErrorAction); Assert-ServiceTest ($AclObject -eq 'test ACL') 'The saved ACL is reapplied' }
	}
	[IO.File]::WriteAllText((Join-Path $work 'old-checkout.txt'), 'old checkout')
	$backup = Join-Path $trash 'member'
	Reset-CiWorkDirectory $work $backup
	Assert-ServiceTest (@(Get-ChildItem -LiteralPath $work -Force).Count -eq 0) 'Cleanup leaves an empty work directory'
	Assert-ServiceTest (Test-Path -LiteralPath (Join-Path $backup 'old-checkout.txt')) 'The old checkout waits in trash'
	if ($nativeWindows) {
		Assert-ServiceTest ((Get-Acl -LiteralPath $work).Sddl -eq $expectedAcl) 'Cleanup preserves the exact owner and restricted ACL'
	}
	[IO.File]::WriteAllText((Join-Path $work 'restore.txt'), 'keep this checkout')
	$failed = Join-Path $trash 'failed-acl'
	& {
		function Set-Acl { param($LiteralPath, $AclObject, $ErrorAction); throw 'Simulated ACL failure' }
		Assert-ServiceThrows { Reset-CiWorkDirectory $work $failed } 'Simulated ACL failure'
	}
	Assert-ServiceTest (Test-Path -LiteralPath (Join-Path $work 'restore.txt')) 'An ACL failure restores the original work directory'
	Assert-ServiceTest (-not (Test-Path -LiteralPath $failed)) 'The restored checkout is not left for trash deletion'
	if ($nativeWindows) {
		Assert-ServiceTest ((Get-Acl -LiteralPath $work).Sddl -eq $expectedAcl) 'Rollback preserves the original permissions'
	}
	$failed = Join-Path $trash 'failed-create'
	& {
		function New-Item { param($ItemType, $Path, $ErrorAction); throw 'Simulated creation failure' }
		Assert-ServiceThrows { Reset-CiWorkDirectory $work $failed } 'Simulated creation failure'
	}
	Assert-ServiceTest (Test-Path -LiteralPath (Join-Path $work 'restore.txt')) 'A creation failure restores the original directory'
	Assert-ServiceTest (-not (Test-Path -LiteralPath $failed)) 'Creation rollback removes the trash destination'
	$failed = Join-Path $trash 'failed-restore'
	& {
		function Set-Acl {
			param($LiteralPath, $AclObject, $ErrorAction)
			[IO.File]::WriteAllText((Join-Path $LiteralPath 'concurrent.txt'), 'new file')
			throw 'Simulated concurrent writer'
		}
		try {
			Reset-CiWorkDirectory $work $failed
			throw 'Expected rollback to fail'
		} catch {
			Assert-ServiceTest ($_.Exception.Data['CiRestoreFailed'] -eq $true) 'An unsafe rollback aborts the full cleanup'
		}
	}
	Assert-ServiceTest (Test-Path -LiteralPath (Join-Path $work 'concurrent.txt')) 'Rollback never deletes concurrent files'
	Assert-ServiceTest (Test-Path -LiteralPath (Join-Path $failed 'restore.txt')) 'A failed rollback retains the original checkout'
	$race = Join-Path $temporary 'rollback-race'
	New-Item -ItemType Directory -Path $race | Out-Null
	[IO.File]::WriteAllText((Join-Path $race 'original.txt'), 'original checkout')
	$failed = Join-Path $trash 'failed-race'
	& {
		function Set-Acl {
			param($LiteralPath, $AclObject, $ErrorAction)
			[IO.Directory]::Delete($LiteralPath, $false)
			throw 'Simulated ACL failure before a concurrent writer'
		}
		function Test-Path {
			param($LiteralPath)
			if ($LiteralPath -eq $race) {
				[void][IO.Directory]::CreateDirectory($race)
				[IO.File]::WriteAllText((Join-Path $race 'concurrent.txt'), 'new file')
				return $false
			}
			return [IO.Directory]::Exists($LiteralPath)
		}
		try { Reset-CiWorkDirectory $race $failed; throw 'Expected destination race to fail' } catch {
			Assert-ServiceTest ($_.Exception.Data['CiRestoreFailed'] -eq $true) 'A rollback destination race aborts cleanup'
		}
	}
	Assert-ServiceTest (Test-Path -LiteralPath (Join-Path $race 'concurrent.txt')) 'A racing destination is left intact'
	Assert-ServiceTest (Test-Path -LiteralPath (Join-Path $failed 'original.txt')) 'Rollback never nests the original inside a racing destination'
} finally {
	Remove-Item -LiteralPath $temporary -Recurse -Force -ErrorAction SilentlyContinue
}
Write-Host 'Windows full-cleanup checks passed.'
