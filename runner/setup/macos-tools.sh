#!/usr/bin/env bash
# CI tools live apart from personal mise configuration and editor settings.
# shellcheck source=runner/setup/macos-clt.sh
source "$WBS_RUNNER_SOURCE/runner/setup/macos-clt.sh"

wbs_install_macos_tools() {
	local brew_path tool installer coreutils_prefix missing=()
	wbs_install_clt
	case "$WBS_BOOTSTRAP_ARCH" in
	arm64) brew_path=/opt/homebrew/bin/brew ;;
	x86_64) brew_path=/usr/local/bin/brew ;;
	*)
		echo 'Unsupported Mac architecture.' >&2
		return 1
		;;
	esac
	if [ ! -x "$brew_path" ]; then
		printf '\n==> Installing Homebrew (macOS may ask for your password)\n'
		sudo -v
		installer=$(mktemp)
		curl --fail --silent --show-error --location --retry 3 --connect-timeout 15 --max-time 60 \
			https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh -o "$installer"
		if ! NONINTERACTIVE=1 /bin/bash "$installer"; then
			rm -f "$installer"
			return 1
		fi
		rm -f "$installer"
	fi
	eval "$("$brew_path" shellenv)"
	printf '\n==> Installing Git and native build tools\n'
	for tool in git gh mise jq cmake ninja pkgconf zstd ccache sccache coreutils; do
		if ! "$brew_path" list --formula "$tool" >/dev/null 2>&1; then missing+=("$tool"); fi
	done
	if [ -n "${missing[*]-}" ]; then "$brew_path" install "${missing[@]}"; fi
	coreutils_prefix=$("$brew_path" --prefix coreutils)
	export PATH="$coreutils_prefix/libexec/gnubin:$PATH"

	export MISE_DATA_DIR="$HOME/actions-runner/toolchain"
	export MISE_GLOBAL_CONFIG_FILE="$MISE_DATA_DIR/config.toml"
	export MISE_CACHE_DIR="$MISE_DATA_DIR/cache" MISE_STATE_DIR="$MISE_DATA_DIR/state"
	mkdir -p "$MISE_DATA_DIR"
	cat >"$MISE_GLOBAL_CONFIG_FILE.next" <<'CONFIG'
[tools]
node = "22"
pnpm = "latest"
yarn = "1"
python = "3.15"
rust = "latest"
java = "temurin-21"
uv = "0.9"

[env]
RUSTC_WRAPPER = "sccache"
SCCACHE_CACHE_SIZE = "20G"
CONFIG
	mv "$MISE_GLOBAL_CONFIG_FILE.next" "$MISE_GLOBAL_CONFIG_FILE"
	printf '\n==> Installing Node, pnpm, Python, Rust and Java for CI\n'
	pushd "$MISE_DATA_DIR" >/dev/null || return 1
	MISE_CEILING_PATHS="$MISE_DATA_DIR" mise trust --quiet "$MISE_GLOBAL_CONFIG_FILE"
	MISE_CEILING_PATHS="$MISE_DATA_DIR" mise install --yes
	MISE_CEILING_PATHS="$MISE_DATA_DIR" mise reshim
	eval "$(MISE_CEILING_PATHS="$MISE_DATA_DIR" mise env --shell bash)"
	export JAVA_HOME WBS_RUNNER_NODE
	JAVA_HOME=$(MISE_CEILING_PATHS="$MISE_DATA_DIR" mise where java)
	WBS_RUNNER_NODE=$(MISE_CEILING_PATHS="$MISE_DATA_DIR" mise which node)
	popd >/dev/null || return 1
	export PATH="$MISE_DATA_DIR/shims:$PATH"
	"$WBS_RUNNER_NODE" --version
	"$JAVA_HOME/bin/java" -version
}
