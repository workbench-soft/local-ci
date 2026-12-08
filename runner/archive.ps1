# Dot-sourced by runner/install.ps1: Get-RunnerArchive downloads the newest runner and checks its hash.
function Get-RunnerArchive {
	Write-Step 'Finding the latest runner release'
	# An empty API quota or a dropped connection left $release empty, and the
	# script stopped on a null tag_name. It waits for the quota and tries 3 times.
	$release = $null
	foreach ($try in 1..3) {
		Wait-GitHubQuota 50
		$release = try { gh api repos/actions/runner/releases/latest 2>$null | ConvertFrom-Json } catch { $null }
		if ($release.tag_name) { break }
		Write-Warning "GitHub did not return the runner release ($try of 3)."
		Start-Sleep -Seconds (30 * $try)
	}
	if (-not $release.tag_name) { throw 'GitHub did not return the latest runner release. Check gh auth status and gh api rate_limit, then run this again.' }
	$version = $release.tag_name.TrimStart('v')
	# The release notes list each file's hash between BEGIN SHA and END SHA.
	if ($release.body -notmatch 'BEGIN SHA win-x64 -->([0-9a-f]+)<') { throw 'No win-x64 hash in the release notes' }
	$expectedHash = $Matches[1]
	$file = "actions-runner-win-x64-$version.zip"

	Write-Step "Downloading $file"
	$zip = Join-Path $env:TEMP $file
	Invoke-WebRequest -UseBasicParsing -OutFile $zip "https://github.com/actions/runner/releases/download/v$version/$file"
	if ((Get-FileHash -Algorithm SHA256 $zip).Hash -ne $expectedHash) { throw "SHA256 of $file does not match the release notes" }
	return $zip
}
