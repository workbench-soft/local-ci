function Assert-RunnerServicePath([string]$Path, [string]$Expected) {
  if ([IO.Path]::GetFullPath($Path).TrimEnd('\') -ne [IO.Path]::GetFullPath($Expected).TrimEnd('\')) {
    throw 'This service command only manages the dedicated Workbench member runner folders.'
  }
  # A junction must not turn an allowed folder into another runner's directory.
  $current = Get-Item -LiteralPath $Path -Force -ErrorAction SilentlyContinue
  while ($current) {
    if ($current.Attributes -band [IO.FileAttributes]::ReparsePoint) { throw 'Runner folders must not contain junctions or symbolic links.' }
    $current = $current.Parent
  }
}

function Protect-RunnerServiceDirectory([string]$Path, [Security.Principal.SecurityIdentifier]$OperatorSid) {
  if (-not (Test-Path -LiteralPath $Path -PathType Container)) { throw "Runner folder is missing: $Path" }
  $acl = [Security.AccessControl.DirectorySecurity]::new()
  $acl.SetAccessRuleProtection($true, $false)
  $acl.SetOwner($OperatorSid)
  foreach ($sid in $OperatorSid.Value, 'S-1-5-18', 'S-1-5-32-544') {
    $identifier = [Security.Principal.SecurityIdentifier]::new($sid)
    $rule = [Security.AccessControl.FileSystemAccessRule]::new($identifier, 'FullControl', 'ContainerInherit,ObjectInherit', 'None', 'Allow')
    [void]$acl.AddAccessRule($rule)
  }
  Set-Acl -LiteralPath $Path -AclObject $acl
}

function Assert-RunnerServiceOwner($Task, [string]$Directory, [Security.Principal.SecurityIdentifier]$OperatorSid) {
  if (-not $Task) { return }
  $actions = @($Task.Actions)
  if ($actions.Count -ne 1 -or $actions[0].WorkingDirectory -ne $Directory) {
    throw 'A task with this name belongs to another runner. It was left unchanged.'
  }
  $owner = $Task.Principal.UserId
  $sid = if ($owner -match '^S-1-') { [Security.Principal.SecurityIdentifier]::new($owner) } else {
    [Security.Principal.NTAccount]::new($owner).Translate([Security.Principal.SecurityIdentifier])
  }
  if ($sid.Value -ne $OperatorSid.Value) { throw 'The existing runner task belongs to another Windows account. It was left unchanged.' }
}
