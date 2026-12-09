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
exec powershell.exe -NoProfile -NonInteractive -ExecutionPolicy RemoteSigned -File "$hook"
