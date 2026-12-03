#!/usr/bin/env bash
# The job started hook of each Oracle runner: ACTIONS_RUNNER_HOOK_JOB_STARTED in .env points here,
# through the copy runner/oracle.sh keeps in ~/actions-runner/hooks. The Linux twin of
# runner/clean-work.ps1. It cleans only this runner's own work folder, so the job of the other
# runner on the VM keeps its checkout. A repo folder unused for RUNNER_CLEAN_DAYS days goes, and
# every repo folder but the current one goes when the disk has less than RUNNER_CLEAN_MIN_FREE_GB free.
# On 2026-12-04 the 96 GB disk filled with 59 GB of old checkouts and 4 GB of _diag logs, and
# chatgpt-auto-continue failed in mise and Playwright with "No space left on device".
set -u

workspace="${RUNNER_WORKSPACE:-}"
if [ -z "$workspace" ]; then
	echo "clean-work: skipped, RUNNER_WORKSPACE is not set"
	exit 0
fi
root=$(dirname "$workspace")
days="${RUNNER_CLEAN_DAYS:-3}"
min_free_gb="${RUNNER_CLEAN_MIN_FREE_GB:-25}"
free_gb() { df -Pk "$root" | awk 'NR==2 { print int($4 / 1048576) }'; }

# A checkout leaves the top folder's time as it was, so the hook marks the last use itself.
mkdir -p "$workspace" && touch "$workspace"

free=$(free_gb)
low=0
[ "$free" -lt "$min_free_gb" ] && low=1
for dir in "$root"/*/; do
	dir="${dir%/}"
	name=$(basename "$dir")
	case "$name" in _* | "$(basename "$workspace")") continue ;; esac
	if [ "$low" = 1 ] || [ -n "$(find "$dir" -maxdepth 0 -mtime +"$days")" ]; then
		echo "clean-work: removing $name"
		rm -rf --one-file-system "$dir" || echo "clean-work: $name stays until a later job"
	fi
done

# The runner writes a log per job into _diag and keeps them all: 2 GB per runner by 2026-12-04.
find "$(dirname "$root")/_diag" -maxdepth 1 -type f -name '*.log' -mtime +2 -delete 2>/dev/null

# On a low disk the shared download caches go too. Each holds only copies that a job fetches
# again, and the installs that jobs run from, such as mise installs, stay.
if [ "$low" = 1 ]; then
	rm -rf "$HOME/.cache/mise" "$HOME/.npm/_cacache" 2>/dev/null
	command -v pnpm >/dev/null && pnpm store prune >/dev/null 2>&1
	command -v uv >/dev/null && uv cache prune >/dev/null 2>&1
	# The tool cache of setup-* actions, unused for a day.
	find "$root/_tool" -mindepth 2 -maxdepth 2 -type d -mtime +1 -exec rm -rf {} + 2>/dev/null
fi
echo "clean-work: $(free_gb) GB free on the disk of $root"
exit 0
