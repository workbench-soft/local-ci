#!/bin/sh
# Gate release writes and cancellation on current Checks for the source commit.
set -eu
gate_dir=$(dirname "$0")
# shellcheck source-path=SCRIPTDIR
# shellcheck source=release-queries.sh
. "$gate_dir/release-queries.sh"

select_build() {
  current=$(current_checks)
  if [ "$current" != success ]; then
    echo "Current Checks of $SHA are $current; publication defers."
    return
  fi
  run=$(runs "$RELEASE_WORKFLOW" '.[0].id // empty')
  [ -n "$run" ] || return 0
  # Native acceptance belongs inside build before the cache is saved.
  build=$(job "$run" build)
  if [ "$build" != completed/success ]; then
    echo "The build of $SHA is $build; publication stays blocked."
    return
  fi
  publish=$(job "$run" publish)
  case $publish in
    # A completed publisher may have deferred while Checks were pending.
    completed/skipped | completed/success | completed/failure | completed/timed_out | completed/cancelled) ;;
    *)
      echo "Run $run still owns publication of $SHA ($publish)."
      return
      ;;
  esac
  current=$(current_checks)
  if [ "$current" = success ]; then
    echo "run=$run" >>"$GITHUB_OUTPUT"
  else
    echo "Current Checks of $SHA are now $current; publication stays blocked."
  fi
}

case $1 in
  checks)
    result=$(current_checks)
    echo "Checks of $SHA: $result"
    [ "$result" != none ] || echo "No Checks run for $SHA. Start Checks on main with your own token."
    echo "checks=$result" >>"$GITHUB_OUTPUT"
    ;;
  ready)
    current=$(current_checks)
    if [ "$current" != success ]; then
      echo "::error::Current Checks of $SHA are $current; release writes are blocked." >&2
      exit 1
    fi
    ;;
  build) select_build ;;
  publish)
    if [ "$GITHUB_EVENT_NAME" = workflow_run ]; then
      select_build
    else
      current=$(current_checks)
      if [ "$current" = success ]; then
        echo "run=$GITHUB_RUN_ID" >>"$GITHUB_OUTPUT"
      else
        echo "Current Checks of $SHA are $current; this publisher defers."
      fi
    fi
    ;;
  cancel)
    targets=$(runs "$RELEASE_WORKFLOW" '.[] | select(.status != "completed") | .id')
    for run in $targets; do
      # A delayed failure callback must respect a newer Checks attempt.
      current=$(current_checks)
      case $current in
        failure | timed_out) ;;
        *)
          echo "Checks of $SHA are $current; Release run $run keeps running."
          continue
          ;;
      esac
      echo "Checks of $SHA failed, so Release run $run stops."
      gh run cancel "$run" --repo "$repo" || true
    done
    ;;
  *)
    echo "usage: release-gate.sh checks|ready|build|publish|cancel" >&2
    exit 2
    ;;
esac
