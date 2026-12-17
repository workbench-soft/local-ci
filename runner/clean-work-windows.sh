#!/usr/bin/env bash
# GitHub starts .ps1 hooks without an execution-policy flag on Windows.
set -eu
hook_dir=$(cd -- "$(dirname -- "$0")" && pwd -P)
hook=$(cygpath -w "$hook_dir/clean-work.ps1")
export MSYS2_ARG_CONV_EXCL='*'
# runner/install.ps1 sets RUNNER_HEAVY on heavy runners, where a heavy job drops to below normal.
if [ "${RUNNER_HEAVY:-}" = 1 ] && [ -f "$hook_dir/job-priority.ps1" ]; then
  powershell.exe -NoProfile -NonInteractive -ExecutionPolicy RemoteSigned -File "$(cygpath -w "$hook_dir/job-priority.ps1")" || true
fi
# A node_modules from before pnpm-junctions.cjs holds symlinks an elevated runner can't follow, and pnpm
# keeps a link that points to the right place. So each runner drops its old ones once.
root=$(dirname -- "$(cygpath -u "${RUNNER_WORKSPACE:-}")")
if [[ "${NODE_OPTIONS:-}" == *pnpm-junctions.cjs* && -n "${RUNNER_WORKSPACE:-}" && ! -e "$root/.junctions-1" ]]; then
  count=0 kept=0
  while IFS= read -r -d '' old; do
    count=$((count + 1))
    mv -- "$old" "$root/_trash-links-$$-$count" || kept=$((kept + 1))
  done < <(find "$root"/[!_]*/ -maxdepth 8 -name node_modules -prune -print0 2>/dev/null)
  echo "clean-work: dropped $((count - kept)) node_modules with old links, $kept in use"
  if [ "$kept" = 0 ]; then : >"$root/.junctions-1"; fi
fi
exec powershell.exe -NoProfile -NonInteractive -ExecutionPolicy RemoteSigned -File "$hook"
