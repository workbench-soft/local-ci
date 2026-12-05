#!/usr/bin/env bash
# Pins and SHA256 values published at https://developer.android.com/studio/.
wbs_install_android() (
	local sdk archive checksum tools_root package
	tools_root="$ANDROID_HOME/cmdline-tools/workbench-15859902"
	sdk="$tools_root/bin/sdkmanager"
	case "$WBS_BOOTSTRAP_ARCH" in
	arm64)
		archive=commandlinetools-mac_arm64-15859902_latest.zip
		checksum=835b62a26162b229b441d1f6d4680383815a270809eb33522c0d480fa5002c4e
		;;
	x86_64)
		archive=commandlinetools-mac_x86_64-15859902_latest.zip
		checksum=c5a6378ab5cf7e0d5701921405115befff13e9ff7417fb588389338f8bd050f3
		;;
	*)
		echo 'Unsupported Android tools architecture.' >&2
		return 1
		;;
	esac
	# Bash 3.2 unwinds function locals before EXIT after errexit; this subshell owns its temporary path.
	wbs_android_stage=$(mktemp -d)
	trap 'rm -rf "$wbs_android_stage"' EXIT
	if [ ! -x "$sdk" ]; then
		printf '\n==> Downloading and verifying Android command-line tools\n'
		curl --fail --silent --show-error --location --retry 3 --connect-timeout 15 --max-time 600 \
			"https://dl.google.com/android/repository/$archive" -o "$wbs_android_stage/tools.zip"
		printf '%s  %s\n' "$checksum" "$wbs_android_stage/tools.zip" | shasum -a 256 -c -
		unzip -q "$wbs_android_stage/tools.zip" -d "$wbs_android_stage/extracted"
		[ -x "$wbs_android_stage/extracted/cmdline-tools/bin/sdkmanager" ] ||
			{
				echo 'The Android tools archive is incomplete.' >&2
				return 1
			}
		mkdir -p "$ANDROID_HOME/cmdline-tools"
		mv "$wbs_android_stage/extracted/cmdline-tools" "$tools_root"
	fi
	# Repository launch checks use latest; preserve any SDK tools already installed there.
	if [ ! -e "$ANDROID_HOME/cmdline-tools/latest" ] && [ ! -L "$ANDROID_HOME/cmdline-tools/latest" ]; then
		ln -s workbench-15859902 "$ANDROID_HOME/cmdline-tools/latest"
	fi
	printf '\n==> Installing Android SDK packages and accepting their standard licenses\n'
	# yes may exit 141 when Java closes stdin; only sdkmanager's status decides success.
	(
		set +o pipefail
		yes | "$sdk" "--sdk_root=$ANDROID_HOME" --licenses >/dev/null
	)
	local packages=('platform-tools' 'ndk;27.1.12297006' 'platforms;android-36' 'platforms;android-37.0'
		'build-tools;35.0.0' 'build-tools;36.0.0' 'build-tools;37.0.0' 'cmake;3.22.1')
	(
		set +o pipefail
		yes | "$sdk" "--sdk_root=$ANDROID_HOME" --install "${packages[@]}"
	)
	for package in "${packages[@]}"; do
		[ -f "$ANDROID_HOME/${package//;/\/}/package.xml" ] ||
			{
				echo "Android SDK package did not install: $package" >&2
				return 1
			}
	done
)

# These exports must also reach the Node enrollment process and its service files.
export ANDROID_HOME="${ANDROID_HOME:-$HOME/Library/Android/sdk}"
export ANDROID_SDK_ROOT="$ANDROID_HOME"
export PATH="$ANDROID_HOME/cmdline-tools/workbench-15859902/bin:$ANDROID_HOME/platform-tools:$PATH"
