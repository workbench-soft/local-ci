#!/usr/bin/env bash
# Paste into macOS Terminal: /bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/workbench-soft/local-ci/main/setup-runner.sh)"
set -euo pipefail
umask 077
case "${1:-}" in
--help | --plan)
	cat <<'PLAN'
Workbench Soft runner setup for Mac

Lite installs a minimal Node runtime; Full adds Git/Homebrew, native build tools,
Android and CI languages. GitHub sign-in is needed only for first enrollment.
The installer accepts the downloaded tool packages' standard license terms.
macOS may ask for your administrator password. No GitHub token is pasted.
One runner starts in your login session. Keep this Mac awake to receive jobs.
Apple Silicon and Intel are detected automatically; macOS 13.5 or later is required.
Current macOS is recommended; older versions and Intel depend on upstream support.
Lite needs 8 GiB free; Full 20 GiB. Rerun to upgrade Lite.
Run the same command again to resume an interrupted setup.
PLAN
	exit 0
	;;
"") ;;
*)
	printf 'Unknown option: %s. Use --help or --plan.\n' "$1" >&2
	exit 2
	;;
esac
json_value() {
	osascript -l JavaScript -e 'function run(a) { var o = JSON.parse(a[0]); return a[1] === "ready" ? String(o.ready === true) : o.object.sha; }' "$1" "$2"
}
[ "$(uname -s)" = Darwin ] || {
	echo 'Run this installer in macOS Terminal.' >&2
	exit 1
}
[ "$(id -u)" -ne 0 ] || {
	echo 'Run as your normal macOS user, without sudo.' >&2
	exit 1
}
mac_version=$(sw_vers -productVersion)
mac_major=${mac_version%%.*}
mac_minor=${mac_version#*.}
mac_minor=${mac_minor%%.*}
if [ "$mac_major" -lt 13 ] || { [ "$mac_major" -eq 13 ] && [ "$mac_minor" -lt 5 ]; }; then
	echo 'macOS 13.5 or later is required by the runner service runtime.' >&2
	exit 1
fi
arch=$(uname -m)
if [ "$(sysctl -in sysctl.proc_translated 2>/dev/null || true)" = 1 ]; then arch=arm64; fi
case "$arch" in arm64 | x86_64) ;; *)
	echo "Unsupported Mac architecture: $arch" >&2
	exit 1
	;;
esac
echo 'Checking Workbench Soft enrollment before downloading any tools...'
if ! health=$(curl --fail --silent --show-error --location --retry 2 --connect-timeout 15 --max-time 30 \
	https://runners.workbench-soft.com/health) ||
	[ "$(json_value "$health" ready 2>/dev/null || true)" != true ]; then
	echo 'Runner enrollment is not ready. No tools were installed. Contact the Workbench Soft organization owner.' >&2
	exit 1
fi
available_kib=$(df -Pk "$HOME" | awk 'NR == 2 { print $4 }')
if [ "$available_kib" -lt 8388608 ]; then
	echo 'At least 8 GiB free is needed, even for Lite.' >&2
	exit 1
fi
export WBS_RUNNER_PROFILE=lite
[ "$available_kib" -lt 20971520 ] || WBS_RUNNER_PROFILE=full

echo 'Downloading the Workbench Soft installer...'
ref=$(curl --fail --silent --show-error --location --retry 3 --connect-timeout 15 --max-time 60 \
	https://api.github.com/repos/workbench-soft/local-ci/git/ref/heads/main)
commit=$(json_value "$ref" sha)
[[ "$commit" =~ ^[0-9a-f]{40}$ ]] || {
	echo 'GitHub returned an invalid source revision.' >&2
	exit 1
}
source_root="$HOME/actions-runner/setup/$commit"
download_dir=''
trap '[ -z "$download_dir" ] || rm -rf "$download_dir"' EXIT
if [ ! -f "$source_root/runner/enroll/main.mjs" ]; then
	mkdir -p "$HOME/actions-runner/setup"
	download_dir=$(mktemp -d "$HOME/actions-runner/setup/.download.XXXXXX")
	curl --fail --silent --show-error --location --retry 3 --connect-timeout 15 --max-time 300 \
		"https://api.github.com/repos/workbench-soft/local-ci/tarball/$commit" -o "$download_dir/source.tar.gz"
	mkdir "$download_dir/source"
	tar -xzf "$download_dir/source.tar.gz" -C "$download_dir/source" --strip-components 1
	[ -f "$download_dir/source/runner/enroll/main.mjs" ] && [ -f "$download_dir/source/runner/setup/macos.sh" ] ||
		{
			echo 'The downloaded installer is incomplete. Run the command again.' >&2
			exit 1
		}
	mv "$download_dir/source" "$source_root"
fi
rm -rf "$download_dir"
download_dir=''
export WBS_RUNNER_SOURCE="$source_root"
if [ "$arch" = arm64 ] && [ "$(uname -m)" != arm64 ]; then
	exec /usr/bin/arch -arm64 /bin/bash "$source_root/runner/setup/macos.sh"
fi
exec /bin/bash "$source_root/runner/setup/macos.sh"
