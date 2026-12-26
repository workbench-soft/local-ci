# Registers the missing runners and removes the extra ones. runner/install.ps1 runs this file in its own scope.

$missing = @($runners | Where-Object { -not (Test-Path -LiteralPath (Join-Path $_.Dir '.runner')) })
foreach ($runner in $runners | Where-Object { $missing -notcontains $_ }) {
	Write-Step "$($runner.Name) in $($runner.Dir) is already registered"
}
if ($missing.Count) {
	$zip = Get-RunnerArchive
	# One token registers every runner within its hour.
	$token = Get-RegistrationToken
	foreach ($runner in $missing) { Install-Runner $runner $zip $token }
	Remove-Item $zip
}

Write-Step "Giving the first $heavyCount runners the heavy label"
Sync-RunnerLabels $runners

$extra = @(Get-ExtraRunners)
if ($extra.Count) {
	$removeToken = try { gh api -X POST "orgs/$org/actions/runners/remove-token" --jq .token 2>$null } catch { $null }
	if (-not $removeToken) { throw "gh got no removal token. Removing a runner takes an org admin login with the admin:org scope: gh auth refresh -s admin:org" }
	foreach ($runner in $extra) { Remove-Runner $runner $removeToken }
}
