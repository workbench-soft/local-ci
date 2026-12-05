#!/usr/bin/env bash
# Apple supplies the C/C++ toolchain required by native Node and Rust builds.
wbs_install_clt() (
	if xcode-select -p >/dev/null 2>&1 && xcrun --find clang >/dev/null 2>&1; then return; fi
	printf '\n==> Installing Apple Command Line Tools (macOS may ask for your password)\n'
	sudo -v
	local marker='/tmp/.com.apple.dt.CommandLineTools.installondemand.in-progress' created=0 label
	if [ ! -e "$marker" ]; then touch "$marker"; created=1; fi
	trap '[ "$created" -eq 0 ] || rm -f "$marker"' EXIT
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
