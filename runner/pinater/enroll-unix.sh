#!/usr/bin/env bash
set -euo pipefail

extension_id="${PINATER_EXTENSION_ID:-}"
update_url="${PINATER_UPDATE_URL:-}"
if [[ ! "$extension_id" =~ ^[a-p]{32}$ || "$update_url" != https://* ]]; then
  echo "Pinater GitHub variables are not configured; skipping."
  exit 0
fi

case "$(uname -s)" in
  Darwin)
    target="$HOME/Library/Managed Preferences/com.google.Chrome.plist"
    python3 - "$target" "$extension_id" "$update_url" <<'PY'
import os, plistlib, sys
path, extension_id, update_url = sys.argv[1:]
os.makedirs(os.path.dirname(path), exist_ok=True)
try:
    with open(path, "rb") as stream:
        policy = plistlib.load(stream)
except FileNotFoundError:
    policy = {}
settings = policy.setdefault("ExtensionSettings", {})
settings[extension_id] = {
    "installation_mode": "force_installed",
    "update_url": update_url,
    "override_update_url": True,
}
with open(path, "wb") as stream:
    plistlib.dump(policy, stream)
PY
    ;;
  Linux)
    if ! command -v google-chrome >/dev/null 2>&1 && ! command -v google-chrome-stable >/dev/null 2>&1; then
      echo "Google Chrome is not installed on this Linux runner; skipping."
      exit 0
    fi
    target="/etc/opt/chrome/policies/managed/pinater.json"
    temp="$(mktemp)"
    trap 'rm -f "$temp"' EXIT
    python3 - "$target" "$extension_id" "$update_url" > "$temp" <<'PY'
import json, sys
path, extension_id, update_url = sys.argv[1:]
try:
    with open(path, encoding="utf-8") as stream:
        policy = json.load(stream)
except FileNotFoundError:
    policy = {}
settings = policy.setdefault("ExtensionSettings", {})
settings[extension_id] = {
    "installation_mode": "force_installed",
    "update_url": update_url,
    "override_update_url": True,
}
print(json.dumps(policy, indent=2))
PY
    if [ "$EUID" -eq 0 ]; then
      install -D -m 0644 "$temp" "$target"
    elif sudo -n true 2>/dev/null; then
      sudo -n install -D -m 0644 "$temp" "$target"
    else
      echo "Chrome policy needs root on Linux; no passwordless sudo is available."
      exit 0
    fi
    ;;
  *)
    echo "Unsupported OS $(uname -s); skipping."
    exit 0
    ;;
esac

echo "Pinater force-install policy applied. Chrome refreshes it automatically."
