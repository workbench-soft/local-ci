#!/usr/bin/env bash
# Makes an Oracle Always Free ARM VM a runner of the org, over SSH from this PC.
# The PC asks GitHub for the registration token, so the VM needs no GitHub login.
# Usage: ./runner/oracle.sh ubuntu@<vm address> [runner count, 2 by default]
set -euo pipefail

host="${1:?Usage: ./runner/oracle.sh ubuntu@<vm address> [runner count]}"
count="${2:-2}"
org="${RUNNER_ORG:-workbench-soft}"
export GH_PAGER=cat

if ! [[ "$count" =~ ^[1-9][0-9]*$ ]]; then
	echo "The runner count must be 1 or more" >&2
	exit 1
fi

token=$(gh api -X POST "orgs/$org/actions/runners/registration-token" --jq .token)
release=$(gh api repos/actions/runner/releases/latest)
version=$(jq -r .tag_name <<<"$release")
version="${version#v}"
# The release notes carry the SHA256 of each archive between BEGIN and END markers.
sha=$(jq -r .body <<<"$release" | sed -n 's/.*BEGIN SHA linux-arm64 -->\([0-9a-f]*\)<!-- END.*/\1/p')
if [ -z "$sha" ]; then
	echo "No SHA256 for the linux-arm64 runner in the $version release notes" >&2
	exit 1
fi

# The job start hook that keeps the disk free, sent as base64 so it rides in one argument.
hook=$(base64 -w0 <"$(dirname "$0")/clean-work.sh")

# The VM gets the arguments in order: org, token, version, sha, count, hook.
ssh "$host" bash -s -- "$org" "$token" "$version" "$sha" "$count" "$hook" <<'REMOTE'
set -euo pipefail
org="$1" token="$2" version="$3" sha="$4" count="$5" hook="$6"
mkdir -p "$HOME/actions-runner/hooks"
echo "$hook" | base64 -d >"$HOME/actions-runner/hooks/clean-work.sh"
chmod +x "$HOME/actions-runner/hooks/clean-work.sh"
# Each runner reads the hook from its .env at start, so a runner that lacks the line restarts.
use_hook() {
	local dir="$1" line="ACTIONS_RUNNER_HOOK_JOB_STARTED=$HOME/actions-runner/hooks/clean-work.sh"
	grep -qxF "$line" "$dir/.env" 2>/dev/null && return 0
	sed -i "/^ACTIONS_RUNNER_HOOK_JOB_STARTED=/d" "$dir/.env" 2>/dev/null || true
	echo "$line" >>"$dir/.env"
	[ -f "$dir/.service" ] || return 0
	# A stop kills the running job, so the restart waits until the runner is idle.
	while pgrep -f "$dir/bin/Runner.Worker" >/dev/null; do sleep 10; done
	(cd "$dir" && sudo ./svc.sh stop >/dev/null && sudo ./svc.sh start >/dev/null)
}
archive="actions-runner-linux-arm64-$version.tar.gz"
# needrestart restarts the services of upgraded libraries after an install, the runners too, which
# killed a running job on 2026-12-04. Suspended, it only lists them.
export NEEDRESTART_SUSPEND=1
# The daily unattended upgrade runs needrestart too: on 2026-12-09 it restarted oracle-1 mid-job.
# This rule keeps every runner service out of needrestart's restarts.
echo '$nrconf{override_rc}{qr(^actions\.runner\.)} = 0;' | sudo tee /etc/needrestart/conf.d/50-actions-runner.conf >/dev/null
# A fresh VM runs its first updates through cloud-init and holds the apt lock.
sudo cloud-init status --wait >/dev/null || true
sudo apt-get -o DPkg::Lock::Timeout=600 update -qq
sudo apt-get -o DPkg::Lock::Timeout=600 install -y -qq git gh curl jq unzip zip build-essential pkg-config libssl-dev >/dev/null
# The libraries Playwright's Chromium needs: on 2026-12-04 the Checks of chatgpt-auto-continue stopped on
# "Host system is missing dependencies to run browsers". Jobs run without sudo, so the VM gets them here.
sudo apt-get -o DPkg::Lock::Timeout=600 install -y -qq libasound2t64 libatk-bridge2.0-0t64 libatk1.0-0t64 libatspi2.0-0t64 \
	libcairo2 libcups2t64 libdbus-1-3 libdrm2 libgbm1 libglib2.0-0t64 libnspr4 libnss3 libpango-1.0-0 libxcomposite1 \
	libxdamage1 libxfixes3 libxkbcommon0 libxrandr2 fonts-liberation >/dev/null
cd "$HOME"
if [ ! -f "$archive" ]; then
	curl -fsSL -o "$archive" "https://github.com/actions/runner/releases/download/v$version/$archive"
fi
echo "$sha  $archive" | sha256sum -c -
for n in $(seq 1 "$count"); do
	dir="$HOME/actions-runner/$org-$n"
	if [ -f "$dir/.runner" ]; then
		echo "oracle-$n is registered already"
		use_hook "$dir"
		continue
	fi
	mkdir -p "$dir"
	tar -xzf "$HOME/$archive" -C "$dir"
	(cd "$dir" && ./config.sh --unattended --replace --url "https://github.com/$org" --token "$token" \
		--name "oracle-$n" --labels oracle,cloud --work _work)
	use_hook "$dir"
	(cd "$dir" && sudo ./svc.sh install "$USER" && sudo ./svc.sh start)
done
echo "Oracle runners ready: $count"
REMOTE
