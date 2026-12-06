# Chrome dictionary policies can use expanded registry keys or JSON values.
# Existing keys take precedence over same-named values in Chromium.
function Get-PinaterRegistryJson([string]$Path, [string]$Name) {
  if (-not (Test-Path -LiteralPath $Path)) { return $null }
  $key = Get-Item -LiteralPath $Path
  if ($key.GetValueNames() -notcontains $Name) { return $null }
  $raw = $key.GetValue($Name)
  if ($raw -isnot [string] -or -not $raw.TrimStart().StartsWith('{')) {
    throw "Existing Chrome policy '$Name' is not a JSON object; refusing to overwrite it."
  }
  $json = $raw | ConvertFrom-Json -ErrorAction Stop
  if ($json -isnot [pscustomobject]) { throw "Invalid Chrome policy '$Name'." }
  return $json
}

function Set-PinaterJsonFields($Config, [string]$Url) {
  if ($Config -isnot [pscustomobject]) { throw 'Existing extension policy is not an object.' }
  $Config | Add-Member -NotePropertyName installation_mode -NotePropertyValue force_installed -Force
  $Config | Add-Member -NotePropertyName update_url -NotePropertyValue $Url -Force
  $Config | Add-Member -NotePropertyName override_update_url -NotePropertyValue $true -Force
}

function Set-PinaterRegistryJson([string]$Path, [string]$Name, $Config) {
  $value = ConvertTo-Json -InputObject $Config -Depth 100 -Compress
  New-ItemProperty -LiteralPath $Path -Name $Name -Value $value -PropertyType String -Force | Out-Null
}

function Set-PinaterRegistryPolicy([string]$Base, [string]$Id, [string]$Url) {
  $root = Join-Path $Base 'ExtensionSettings'
  $path = Join-Path $root $Id
  if (Test-Path -LiteralPath $root) {
    if (-not (Test-Path -LiteralPath $path)) {
      $config = Get-PinaterRegistryJson $root $Id
      if ($null -ne $config) {
        Set-PinaterJsonFields $config $Url
        Set-PinaterRegistryJson $root $Id $config
        return
      }
    }
  } else {
    $settings = Get-PinaterRegistryJson $Base 'ExtensionSettings'
    if ($null -ne $settings) {
      $property = $settings.PSObject.Properties[$Id]
      if ($null -eq $property) {
        $config = [pscustomobject]@{}
        $settings | Add-Member -NotePropertyName $Id -NotePropertyValue $config
      } else { $config = $property.Value }
      Set-PinaterJsonFields $config $Url
      Set-PinaterRegistryJson $Base 'ExtensionSettings' $settings
      return
    }
  }
  if (-not (Test-Path -LiteralPath $path)) { New-Item -Path $path -Force | Out-Null }
  New-ItemProperty -LiteralPath $path -Name installation_mode -Value force_installed -PropertyType String -Force | Out-Null
  New-ItemProperty -LiteralPath $path -Name update_url -Value $Url -PropertyType String -Force | Out-Null
  New-ItemProperty -LiteralPath $path -Name override_update_url -Value 1 -PropertyType DWord -Force | Out-Null
}

function Get-PinaterRegistryPolicy([string]$Base, [string]$Id) {
  $root = Join-Path $Base 'ExtensionSettings'
  $path = Join-Path $root $Id
  if (Test-Path -LiteralPath $root) {
    if (Test-Path -LiteralPath $path) { return (Get-ItemProperty -LiteralPath $path) }
    return (Get-PinaterRegistryJson $root $Id)
  }
  $settings = Get-PinaterRegistryJson $Base 'ExtensionSettings'
  if ($null -ne $settings) {
    $property = $settings.PSObject.Properties[$Id]
    if ($null -ne $property) { return $property.Value }
  }
  return $null
}
