#!/usr/bin/env bash
# This stage runs from the single source revision fetched by setup-runner.sh.
set -euo pipefail
umask 077
trap 'printf "\nSetup stopped. Fix the error above, then run the same command to resume.\n" >&2' ERR

[ "$(uname -s)" = Darwin ] || {
	echo 'This setup stage requires macOS.' >&2
	exit 1
}
[ "$(id -u)" -ne 0 ] || {
	echo 'Run this setup as your normal user, without sudo.' >&2
	exit 1
}
export WBS_RUNNER_SOURCE
WBS_RUNNER_SOURCE=$(cd "$(dirname "$0")/../.." && pwd)
export WBS_BOOTSTRAP_ARCH
WBS_BOOTSTRAP_ARCH=$(uname -m)

# shellcheck source=runner/setup/macos-tools.sh
source "$WBS_RUNNER_SOURCE/runner/setup/macos-tools.sh"
if [ "${WBS_RUNNER_PROFILE:-full}" = lite ]; then
	# shellcheck source=runner/setup/macos-lite.sh
	source "$WBS_RUNNER_SOURCE/runner/setup/macos-lite.sh"
	wbs_setup_lite_environment
else
	# shellcheck source=runner/setup/macos-android.sh
	source "$WBS_RUNNER_SOURCE/runner/setup/macos-android.sh"
	wbs_install_macos_tools
	wbs_install_android
fi
printf '\n==> Configuring Pinater Chrome when management is available\n'
bash "$WBS_RUNNER_SOURCE/runner/pinater/enroll-unix.sh"
printf '\n==> Checking runner registration; GitHub sign-in only if needed\n'
"$WBS_RUNNER_NODE" "$WBS_RUNNER_SOURCE/runner/enroll/main.mjs"
