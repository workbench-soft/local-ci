#!/usr/bin/env bash
# Apple supplies the C/C++ toolchain required by native Node and Rust builds.
wbs_install_clt() (
	if xcode-select -p >/dev/null 2>&1 && xcrun --find clang >/dev/null 2>&1; then return; fi
	printf '\n==> Installing Apple Command Line Tools (macOS may ask for your password)\n'
	sudo -v
	local label
	# Keep cleanup state in the subshell so Bash 3.2 retains it after errexit unwinds function locals.
	wbs_clt_marker='/tmp/.com.apple.dt.CommandLineTools.installondemand.in-progress'
	wbs_clt_created=0
	if [ ! -e "$wbs_clt_marker" ]; then
		touch "$wbs_clt_marker"
		wbs_clt_created=1
	fi
	trap '[ "$wbs_clt_created" -eq 0 ] || rm -f "$wbs_clt_marker"' EXIT
	label=$(softwareupdate --list | awk -F'*' '/^[[:space:]]*\*/ && /Command Line Tools/ {print $2}' |
		sed -e 's/^[[:space:]]*Label: //' -e 's/^[[:space:]]*//' | sort | tail -n 1)
	if [ -z "$label" ]; then
		echo 'Apple did not offer Command Line Tools. Install available macOS updates and rerun setup.' >&2
		return 1
	fi
	sudo softwareupdate --install "$label" --verbose
	sudo xcode-select --switch /Library/Developer/CommandLineTools
	xcrun --find clang >/dev/null
)
