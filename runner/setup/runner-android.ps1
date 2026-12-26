# The Android SDK of the runners. runner/install.ps1 sets $androidHome and $androidPackages.

# Android Studio puts the SDK under %LOCALAPPDATA%. The first run copies it to
# the SDK folder, and the copy is the one the runners and sdkmanager use after that.
function Copy-AndroidSdk {
	$old = Join-Path $env:LOCALAPPDATA 'Android\Sdk'
	$sdkmanager = 'cmdline-tools\latest\bin\sdkmanager.bat'
	if ((Test-Path -LiteralPath (Join-Path $androidHome $sdkmanager)) -or -not (Test-Path -LiteralPath (Join-Path $old $sdkmanager))) { return }
	Write-Host "Copying $old to $androidHome"
	# .temp holds the half-written downloads of an interrupted sdkmanager run.
	robocopy $old $androidHome /E /XD .temp /R:1 /W:1 /MT:8 /NFL /NDL /NP | Out-Host
	# robocopy returns 0 to 7 on success.
	if ($LASTEXITCODE -gt 7) { throw "robocopy failed with exit code $LASTEXITCODE" }
}

# jdx/mise-action exports `mise env` into every job, over the runner's .env.
# A global ANDROID_HOME under AppData there sends Gradle back to the old folder.
function Set-MiseAndroidHome {
	$config = Join-Path $HOME '.config\mise\config.toml'
	if (-not (Test-Path -LiteralPath $config)) { return }
	if ((Get-Content -Raw -LiteralPath $config) -notmatch '(?m)^ANDROID_HOME\s*=') { return }
	$value = $androidHome -replace '\\', '/'
	if ((mise env --json | ConvertFrom-Json).ANDROID_HOME -eq $value) { return }
	Write-Host "Pointing ANDROID_HOME in $config at $value"
	mise set --file $config "ANDROID_HOME=$value" | Out-Host
}

function Install-AndroidSdk {
	$sdkmanager = Join-Path $androidHome 'cmdline-tools\latest\bin\sdkmanager.bat'
	if (-not (Test-Path -LiteralPath $sdkmanager)) { Write-Host "No sdkmanager at $sdkmanager, skipping the Android SDK"; return }
	if (-not $env:JAVA_HOME) { $env:JAVA_HOME = mise where java }
	@('y') * 20 | & $sdkmanager --install @androidPackages | Out-Null
	if ($LASTEXITCODE -ne 0) { throw "sdkmanager failed with exit code $LASTEXITCODE" }
}
