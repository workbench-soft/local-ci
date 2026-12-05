# Replace one work directory without dropping its owner or explicit access rules.
function Reset-CiWorkDirectory([string]$Folder, [string]$TrashFolder) {
	if (Test-Path -LiteralPath $TrashFolder) { throw "Cleanup destination already exists: $TrashFolder" }
	$acl = Get-Acl -LiteralPath $Folder -ErrorAction Stop
	Move-Item -LiteralPath $Folder -Destination $TrashFolder -ErrorAction Stop
	try {
		New-Item -ItemType Directory -Path $Folder -ErrorAction Stop | Out-Null
		Set-Acl -LiteralPath $Folder -AclObject $acl -ErrorAction Stop
	} catch {
		$failure = $_
		try {
			# Only the empty replacement may be removed; never discard a concurrent writer's files.
			if (Test-Path -LiteralPath $Folder) { [IO.Directory]::Delete($Folder, $false) }
			Move-Item -LiteralPath $TrashFolder -Destination $Folder -ErrorAction Stop
		} catch {
			$fatal = [InvalidOperationException]::new("Could not restore $Folder after cleanup failed. Original files remain at $TrashFolder; no trash will be deleted. $($_.Exception.Message)")
			$fatal.Data['CiRestoreFailed'] = $true
			throw $fatal
		}
		throw $failure
	}
}
