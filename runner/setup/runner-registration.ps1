# Adds, labels and removes the runners of runner/install.ps1 on GitHub. It reads $org and $count from there.

function Install-Runner($runner, [string]$zip, [string]$token) {
	Write-Step "Registering $($runner.Name) in $($runner.Dir)"
	New-Item -ItemType Directory -Force -Path $runner.Dir | Out-Null
	Expand-Archive -Force -Path $zip -DestinationPath $runner.Dir
	& (Join-Path $runner.Dir 'config.cmd') --unattended --url "https://github.com/$org" --token $token --name $runner.Name --labels $runner.Labels --work $runner.Work | Out-Host
	if ($LASTEXITCODE -ne 0) { throw "config.cmd failed for $($runner.Name)" }
}

# GitHub hands out a token only to an org admin whose login has the admin:org scope.
function Get-RegistrationToken {
	# Windows PowerShell turns gh's stderr into an error, and Stop would throw it.
	$token = try { gh api -X POST "orgs/$org/actions/runners/registration-token" --jq .token 2>$null } catch { $null }
	if ($token) { return $token }
	Write-Host "Copy the token from https://github.com/organizations/$org/settings/actions/runners/new?arch=x64&os=win"
	# The token stays off the screen, as read -s keeps it in runner/install.sh.
	$secure = Read-Host 'Registration token' -AsSecureString
	return [Net.NetworkCredential]::new('', $secure).Password
}

# A runner registered before the heavy label, or moved across the heavy count, gets its labels fixed on GitHub.
# config.cmd sets labels only at registration, and the API changes them without a restart.
function Sync-RunnerLabels($runners) {
	$registered = try { gh api "orgs/$org/actions/runners" --paginate --jq '.runners[] | {id, name, labels: [.labels[].name]}' 2>$null | ConvertFrom-Json } catch { $null }
	if (-not $registered) { Write-Host 'gh could not list the runners, so the heavy label stays as it is'; return }
	foreach ($runner in $runners) {
		$remote = $registered | Where-Object name -eq $runner.Name | Select-Object -First 1
		if (-not $remote) { continue }
		$wantsHeavy = $runner.Labels -match '(^|,)heavy(,|$)'
		$hasHeavy = $remote.labels -contains 'heavy'
		if ($wantsHeavy -and -not $hasHeavy) {
			Write-Host "Adding heavy to $($runner.Name)"
			gh api -X POST "orgs/$org/actions/runners/$($remote.id)/labels" -f 'labels[]=heavy' | Out-Null
		} elseif ($hasHeavy -and -not $wantsHeavy) {
			Write-Host "Removing heavy from $($runner.Name)"
			gh api -X DELETE "orgs/$org/actions/runners/$($remote.id)/labels/heavy" | Out-Null
		}
	}
}

# The runners above the count, from the folders runner n leaves in actions-runner.
function Get-ExtraRunners {
	Get-ChildItem -Directory -LiteralPath (Join-Path $HOME 'actions-runner') -Filter "$org-*" -ErrorAction SilentlyContinue |
		Where-Object { $_.Name.Substring($org.Length + 1) -match '^\d+$' -and [int]$Matches[0] -gt $count } |
		ForEach-Object { Get-Runner ([int]$_.Name.Substring($org.Length + 1)) }
}

function Remove-Runner($runner, [string]$token) {
	Write-Step "Removing $($runner.Name) from GitHub and $($runner.Dir)"
	Stop-RunnerWhenIdle $runner
	Unregister-ScheduledTask -TaskName $runner.Task -Confirm:$false -ErrorAction SilentlyContinue
	if (Test-Path -LiteralPath (Join-Path $runner.Dir '.runner')) {
		& (Join-Path $runner.Dir 'config.cmd') remove --token $token | Out-Host
		if ($LASTEXITCODE -ne 0) { throw "config.cmd remove failed for $($runner.Name)" }
	}
	# node_modules in _work holds paths over 260 characters.
	Remove-Item -LiteralPath "\\?\$($runner.Dir)" -Recurse -Force
	if (Test-Path -LiteralPath $runner.Work) { Remove-Item -LiteralPath "\\?\$($runner.Work)" -Recurse -Force }
}
