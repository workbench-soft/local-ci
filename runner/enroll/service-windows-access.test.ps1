$directory = Join-Path ([IO.Path]::GetTempPath()) ('runner-acl-' + [Guid]::NewGuid().ToString('N'))
Assert-ServiceThrows { Assert-RunnerServicePath $directory "$directory-other" } 'only manages'
& {
  function Get-Item { param($LiteralPath, [switch]$Force, $ErrorAction); return @{ Attributes = [IO.FileAttributes]::ReparsePoint; Parent = $null } }
  Assert-ServiceThrows { Assert-RunnerServicePath $directory $directory } 'junctions'
}
if ([Environment]::OSVersion.Platform -ne 'Win32NT') {
  Write-Host 'Native Windows ACL assertions are deferred to the Windows CI job.'
  return
}
$operator = [Security.Principal.WindowsIdentity]::GetCurrent().User
try {
  New-Item -ItemType Directory -Path $directory | Out-Null
  $acl = Get-Acl -LiteralPath $directory
  $everyone = [Security.Principal.SecurityIdentifier]::new('S-1-1-0')
  $acl.AddAccessRule([Security.AccessControl.FileSystemAccessRule]::new($everyone, 'FullControl', 'ContainerInherit,ObjectInherit', 'None', 'Allow'))
  Set-Acl -LiteralPath $directory -AclObject $acl
  Protect-RunnerServiceDirectory $directory $operator
  $protected = Get-Acl -LiteralPath $directory
  $sids = @($protected.Access | ForEach-Object { $_.IdentityReference.Translate([Security.Principal.SecurityIdentifier]).Value })
  Assert-ServiceTest ($protected.AreAccessRulesProtected) 'The directory stops inheriting broader permissions'
  Assert-ServiceTest ($sids.Count -eq 3 -and $sids -notcontains 'S-1-1-0') 'A previous explicit Everyone grant is removed'
  foreach ($sid in $operator.Value, 'S-1-5-18', 'S-1-5-32-544') { Assert-ServiceTest ($sids -contains $sid) "Required SID $sid retains access" }
  $task = @{ Actions = @(@{ WorkingDirectory = $directory }); Principal = @{ UserId = $operator.Value } }
  Assert-RunnerServiceOwner $task $directory $operator
  Assert-ServiceThrows { Assert-RunnerServiceOwner $task "$directory-other" $operator } 'another runner'
  $task.Principal.UserId = 'S-1-1-0'
  Assert-ServiceThrows { Assert-RunnerServiceOwner $task $directory $operator } 'another Windows account'
} finally { Remove-Item -LiteralPath $directory -Recurse -Force -ErrorAction SilentlyContinue }
