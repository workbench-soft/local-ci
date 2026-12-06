$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'registry-policy.ps1')
$id = 'abcdefghijklmnopabcdefghijklmnop'
$other = 'ponmlkjihgfedcbaponmlkjihgfedcba'
$url = 'https://workbench-soft.com/pinater/updates.xml'
$base = 'HKLM:\SOFTWARE\PinaterPolicySmoke-' + [guid]::NewGuid().ToString('N')
$root = Join-Path $base 'ExtensionSettings'
$path = Join-Path $root $id

function Assert-Policy($Config, [type]$BooleanType) {
  if ($Config.installation_mode -ne 'force_installed' -or $Config.update_url -cne $url) {
    throw 'Incorrect extension policy'
  }
  if ($Config.override_update_url.GetType() -ne $BooleanType -or $Config.override_update_url -ne 1) {
    throw 'Incorrect override type or value'
  }
}

try {
  New-Item -Path $base -Force | Out-Null
  # Existing top-level JSON policy: do not create a competing registry key.
  $settings = @{ $other = @{ installation_mode = 'allowed' }; $id = @{ toolbar_pin = 'force_pinned' } }
  Set-PinaterRegistryJson $base 'ExtensionSettings' $settings
  Set-PinaterRegistryPolicy $base $id $url
  Set-PinaterRegistryPolicy $base $id $url
  Assert-Policy (Get-PinaterRegistryPolicy $base $id) ([bool])
  $json = Get-PinaterRegistryJson $base 'ExtensionSettings'
  if ($json.$other.installation_mode -ne 'allowed' -or $json.$id.toolbar_pin -ne 'force_pinned') {
    throw 'Existing JSON settings were lost'
  }
  if (Test-Path -LiteralPath $root) { throw 'Competing policy key created' }
  Remove-ItemProperty -LiteralPath $base -Name ExtensionSettings
  # Expanded registry: upgrade the old string override, preserve existing fields.
  New-Item -Path $path -Force | Out-Null
  New-ItemProperty -Path $path -Name toolbar_pin -Value force_pinned -PropertyType String | Out-Null
  New-ItemProperty -Path $path -Name override_update_url -Value 'true' -PropertyType String | Out-Null
  Set-PinaterRegistryPolicy $base $id $url
  Set-PinaterRegistryPolicy $base $id $url
  Assert-Policy (Get-PinaterRegistryPolicy $base $id) ([int])
  if ((Get-Item -LiteralPath $path).GetValueKind('override_update_url') -ne 'DWord') {
    throw 'Registry boolean must be DWORD'
  }
  if ((Get-PinaterRegistryPolicy $base $id).toolbar_pin -ne 'force_pinned') {
    throw 'Expanded policy settings were lost'
  }
  Remove-Item -LiteralPath $path -Recurse -Force
  # JSON value nested in an expanded policy: retain its existing properties.
  Set-PinaterRegistryJson $root $id @{ toolbar_pin = 'force_pinned' }
  Set-PinaterRegistryPolicy $base $id $url
  Assert-Policy (Get-PinaterRegistryPolicy $base $id) ([bool])
  if ((Get-PinaterRegistryPolicy $base $id).toolbar_pin -ne 'force_pinned') {
    throw 'Nested policy settings were lost'
  }
  if (Test-Path -LiteralPath $path) { throw 'Competing extension key created' }
  Write-Host 'Chrome policy preserves existing settings and correct boolean types.'
} finally {
  Remove-Item -LiteralPath $base -Recurse -Force -ErrorAction SilentlyContinue
}
