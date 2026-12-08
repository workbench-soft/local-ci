#!/usr/bin/env bash
# GitHub starts .ps1 hooks without an execution-policy flag on Windows.
set -eu
hook_dir=$(cd -- "$(dirname -- "$0")" && pwd -P)
hook=$(cygpath -w "$hook_dir/clean-work.ps1")
export MSYS2_ARG_CONV_EXCL='*'
exec powershell.exe -NoProfile -NonInteractive -ExecutionPolicy RemoteSigned -File "$hook"
