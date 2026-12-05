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
\t# shellcheck source=runner/setup/macos-lite.sh
\tsource "$WBS_RUNNER_SOURCE/runner/setup/macos-lite.sh"
\twbs_setup_lite_environment
else
\t# shellcheck source=runner/setup/macos-android.sh
\tsource "$WBS_RUNNER_SOURCE/runner/setup/macos-android.sh"
\twbs_install_macos_tools
\twbs_install_android
fi
printf '\n==> Opening GitHub sign-in and registering this Mac\n'
"$WBS_RUNNER_NODE" "$WBS_RUNNER_SOURCE/runner/enroll/main.mjs"
