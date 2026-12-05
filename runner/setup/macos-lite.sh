#!/usr/bin/env bash
# A verified minimal Node LTS download; no Homebrew, compiler or Android SDK.
wbs_install_macos_lite() (
  set -euo pipefail
  local root stage line sha filename release extracted
  root="$HOME/actions-runner/lite-node"
  if [ -x "$root/bin/node" ] && "$root/bin/node" --version | grep -Eq '^v22\.'; then
    printf '\n==> Reusing existing Lite Node.js\n'
    return
  fi
  mkdir -p "$HOME/actions-runner"
  stage=$(mktemp -d "$HOME/actions-runner/.lite-node.XXXXXX")
  trap 'rm -rf "$stage"' EXIT
  printf '\n==> Downloading verified Node.js 22 LTS for Lite\n'
  curl --fail --silent --show-error --location --retry 3 --max-time 90 \
    https://nodejs.org/dist/latest-v22.x/SHASUMS256.txt -o "$stage/SHASUMS256.txt"
  line=$(grep -E " node-v22[.][0-9]+[.][0-9]+-darwin-${WBS_BOOTSTRAP_ARCH}[.]tar[.]gz$" \
    "$stage/SHASUMS256.txt" | head -n 1)
  [ -n "$line" ] || { echo 'No supported Node.js archive found.' >&2; return 1; }
  sha=${line%% *}
  filename=${line##* }
  release=${filename%-darwin-*}
  release=${release#node-}
  curl --fail --silent --show-error --location --retry 3 --max-time 300 \
    "https://nodejs.org/dist/$release/$filename" -o "$stage/node.tar.gz"
  if ! printf '%s  %s\n' "$sha" "$stage/node.tar.gz" | shasum -a 256 -c -; then
    echo 'Node.js checksum mismatch. The archive was not extracted.' >&2
    return 1
  fi
  if ! tar -xzf "$stage/node.tar.gz" -C "$stage"; then
    echo 'Node.js archive extraction failed. No tools were installed.' >&2
    return 1
  fi
  extracted="$stage/${filename%.tar.gz}"
  [ -x "$extracted/bin/node" ] || { echo 'Node.js archive is incomplete.' >&2; return 1; }
  [ ! -e "$root" ] || mv "$root" "$stage/previous"
  mv "$extracted" "$root"
  printf 'Lite Node.js: %s\n' "$("$root/bin/node" --version)"
)
wbs_setup_lite_environment() {
  wbs_install_macos_lite || return 1
  export WBS_RUNNER_NODE="$HOME/actions-runner/lite-node/bin/node"
  export PATH="$HOME/actions-runner/lite-node/bin:$PATH"
}
