#!/usr/bin/env bash
set -euo pipefail
url="https://workbench-soft.com/pinater/updates.xml"
id="${PINATER_EXTENSION_ID:-}"
token="${PINATER_CHROME_ENROLLMENT_TOKEN:-}"
if [ -z "$id" ]; then
  xml=$(curl -fsSL --connect-timeout 5 --max-time 10 "$url" || true)
  id=$(printf '%s' "$xml" | sed -n 's/.*appid="\([a-p]\{32\}\)".*/\1/p' | head -n1)
fi
if [[ ! "$id" =~ ^[a-p]{32}$ ]]; then
  echo 'Pinater has no published extension ID yet; provisioning is pending.'
  exit 0
fi
case "$(uname -s)" in
  Darwin)
    if [ -z "$token" ]; then
      echo 'macOS off-store force-install requires Chrome Enterprise Core/MDM; no enrollment token is available.'
      exit 0
    fi
    target="/Library/Google/Chrome/CloudManagementEnrollmentToken"
    if ! sudo -n true 2>/dev/null; then
      echo 'macOS enrollment requires one-time administrator approval.'
      exit 0
    fi
    if sudo -n test -f "$target" && [ "$(sudo -n cat "$target")" != "$token" ]; then
      echo 'Another Chrome enrollment token exists; leaving it unchanged.' >&2
      exit 1
    fi
    sudo -n install -d -m 0755 "$(dirname "$target")"
    printf '%s' "$token" | sudo -n tee "$target" >/dev/null
    echo 'Chrome Enterprise enrollment configured; force-install rule must be set in Admin Console.'
    ;;
  Linux)
    command -v google-chrome >/dev/null || command -v google-chrome-stable >/dev/null || {
      echo 'Google Chrome is not installed; compute-only Linux runner.'
      exit 0
    }
    command -v python3 >/dev/null || { echo 'python3 is required for policy merge.' >&2; exit 1; }
    temp=$(mktemp)
    trap 'rm -f "$temp"' EXIT
    python3 - "$id" "$url" <<'PY' > "$temp"
import json, os, sys
id, url = sys.argv[1:]
path = "/etc/opt/chrome/policies/managed/pinater.json"
try:
    with open(path, encoding="utf-8") as source:
        policy = json.load(source)
except FileNotFoundError:
    policy = {}
policy.setdefault("ExtensionSettings", {})[id] = {
    "installation_mode": "force_installed",
    "update_url": url,
    "override_update_url": True,
}
print(json.dumps(policy, indent=2))
PY
    if [ "$EUID" -eq 0 ]; then
      install -D -m 0644 "$temp" /etc/opt/chrome/policies/managed/pinater.json
    elif sudo -n true 2>/dev/null; then
      sudo -n install -D -m 0644 "$temp" /etc/opt/chrome/policies/managed/pinater.json
    else
      echo 'Linux Chrome policy requires root or passwordless sudo.'
      exit 0
    fi
    echo 'Linux Chrome policy configured.'
    ;;
  *) echo 'Unsupported platform; no changes made.' ;;
esac
