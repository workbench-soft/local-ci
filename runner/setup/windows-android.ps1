# Pinned upstream archive and SHA256: https://developer.android.com/studio/#command-line-tools-only
function Get-SetupAndroidPackages {
	return @('platform-tools', 'emulator', 'system-images;android-36;google_apis;x86_64', 'ndk;27.1.12297006', 'cmake;3.22.1', 'platforms;android-36', 'platforms;android-37.0', 'build-tools;35.0.0', 'build-tools;36.0.0', 'build-tools;37.0.0')
}

function Install-SetupAndroid {
	$env:ANDROID_HOME = Join-Path $env:SystemDrive 'Android\Sdk'
	$env:ANDROID_SDK_ROOT = $env:ANDROID_HOME
	Initialize-SetupCacheDirectory $env:ANDROID_HOME
	$sdkmanager = Join-Path $env:ANDROID_HOME 'cmdline-tools\latest\bin\sdkmanager.bat'
	if (-not (Test-Path -LiteralPath $sdkmanager)) {
		Write-SetupStep 'Downloading and verifying the Android command-line tools'
		$stage = Join-Path $env:TEMP ('workbench-android-' + [Guid]::NewGuid().ToString('N'))
		$archive = "$stage.zip"
		try {
			$sha256 = '90ae805d20434428bffcb699c290860f19bb5f66a67e6b330067e3de801fb04a'
			Get-SetupDownload 'https://dl.google.com/android/repository/commandlinetools-win-15859902_latest.zip' $archive $sha256
			Expand-Archive -LiteralPath $archive -DestinationPath $stage
			$tools = Join-Path $stage 'cmdline-tools'
			if (-not (Test-Path -LiteralPath (Join-Path $tools 'bin\sdkmanager.bat'))) { throw 'The Android tools archive is incomplete.' }
			$destination = Join-Path $env:ANDROID_HOME 'cmdline-tools\latest'
			New-Item -ItemType Directory -Force -Path (Split-Path $destination) | Out-Null
			if (Test-Path -LiteralPath $destination) { throw "An incomplete Android tools folder exists at $destination. Move it aside and run setup again." }
			Move-Item -LiteralPath $tools -Destination $destination
		} finally {
			Remove-Item -LiteralPath $archive -Force -ErrorAction SilentlyContinue
			Remove-Item -LiteralPath $stage -Recurse -Force -ErrorAction SilentlyContinue
		}
	}
	Write-SetupStep 'Installing the Android SDK, native toolchain and build tools'
	Write-Host 'SDK licenses: https://developer.android.com/studio/terms'
	@('y') * 100 | & $sdkmanager "--sdk_root=$env:ANDROID_HOME" --licenses | Out-Host
	if ($LASTEXITCODE -ne 0) { throw 'Android SDK license setup did not finish.' }
	$packages = Get-SetupAndroidPackages
	Invoke-SetupNative $sdkmanager (@("--sdk_root=$env:ANDROID_HOME", '--install') + $packages)
	$env:Path = "$env:ANDROID_HOME\platform-tools;$env:ANDROID_HOME\emulator;$env:ANDROID_HOME\cmdline-tools\latest\bin;$env:Path"
}
