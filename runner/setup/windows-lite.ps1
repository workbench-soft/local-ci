function Install-SetupLite {
  Write-SetupStep 'Installing Git and Node.js LTS for Lite CI'
  Install-SetupPackage 'Git.Git'
  Install-SetupPackage 'OpenJS.NodeJS.LTS'
  Update-SetupPath
  $node = Get-Command node.exe -CommandType Application -ErrorAction SilentlyContinue
  if (-not $node) { throw 'Node.js is unavailable after Lite setup. Run setup again.' }
  $version = Get-SetupNativeOutput $node.Source @('--version')
  if ($version -notmatch '^v(\d+)\.' -or [int]$Matches[1] -lt 22) {
    throw 'Lite requires Node.js 22 or newer. Upgrade Node.js LTS and retry.'
  }
  $env:WBS_RUNNER_NODE = $node.Source
  $git = (Get-Command git.exe -CommandType Application -ErrorAction Stop).Source
  $gitRoot = Split-Path (Split-Path $git)
  $env:Path = "$gitRoot\bin;$gitRoot\usr\bin;$env:Path"
  Write-Host "Lite Node.js: $version. Android and native build tools are not installed."
}
