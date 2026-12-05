#!/usr/bin/env bash
set -euo pipefail

token="${PINATER_CHROME_ENROLLMENT_TOKEN:-}"
if [ -z "$token" ]; then
  echo "PINATER_CHROME_ENROLLMENT_TOKEN is not configured; skipping."
  exit 0
fi

case "$(uname -s)" in
  Darwin)
    if [ ! -d "/Applications/Google Chrome.app" ]; then
      echo "No Google Chrome installation on this Mac runner; skipping."
      exit 0
    fi
    target="$HOME/Library/Google/Chrome/CloudManagementEnrollmentToken"
    mkdir -p "$(dirname "$target")"
    if [ -f "$target" ] && [ "$(cat "$target")" != "$token" ]; then
      echo "A different Chrome enrollment token already exists; refusing to overwrite it." >&2
      exit 1
    fi
    printf '%s' "$token" > "$target"
    chmod 600 "$target"
    ;;
  Linux)
    if ! command -v google-chrome >/dev/null 2>&1 && ! command -v google-chrome-stable >/dev/null 2>&1; then
      echo "No Google Chrome installation on this Linux runner; skipping."
      exit 0
    fi
    target="/etc/opt/chrome/policies/enrollment/CloudManagementEnrollmentToken"
    if [ -f "$target" ] && [ "$(sudo -n cat "$target" 2>/dev/null || true)" != "$token" ]; then
      echo "A different Chrome enrollment token already exists; refusing to overwrite it." >&2
      exit 1
    fi
    sudo -n install -d -m 0755 "$(dirname "$target")"
    printf '%s' "$token" | sudo -n tee "$target" >/dev/null
    ;;
  *)
    echo "Unsupported OS $(uname -s); skipping."
    exit 0
    ;;
esac

echo "Chrome enrollment token configured. Chrome will enroll on its next start."
