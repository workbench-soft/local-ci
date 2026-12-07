#!/bin/sh
set -eu
case "$*" in
  'run cancel '*)
    echo "cancel:$3" >>"$TEST_CALLS"
    exit 0
    ;;
  'release create '*)
    echo "publish:$3" >>"$TEST_CALLS"
    if [ "$TEST_RELEASE_FAIL" = always ] || { [ "$TEST_RELEASE_FAIL" = once ] && [ ! -f "$TEST_ROOT/published" ]; }; then
      : >"$TEST_ROOT/published"
      exit 7
    fi
    exit 0
    ;;
esac
printf '%s\n' "$2" >>"$TEST_QUERIES"
case $2 in
  "repos/test/repo/actions/workflows/$CHECKS_WORKFLOW/runs?head_sha=$SHA&branch=main&per_page=20")
    echo checks >>"$TEST_CALLS"
    if [ "$TEST_API_FAIL" = checks ]; then
      printf 'failure\r\n'
      exit 7
    fi
    if [ "$TEST_API_FAIL" = once ] && [ ! -f "$TEST_ROOT/retried" ]; then
      : >"$TEST_ROOT/retried"
      printf 'failed response body\r\n'
      exit 7
    fi
    result=$TEST_CHECKS
    [ ! -f "$TEST_ROOT/seen" ] || result=$TEST_NEXT
    : >"$TEST_ROOT/seen"
    [ ! -f "$TEST_ROOT/published" ] || result=$TEST_AFTER_PUBLISH
    if [ -f "$TEST_ROOT/runs" ]; then result=$(jq -r "$4" "$TEST_ROOT/runs"); fi
    printf '%s\r\n' "$result"
    ;;
  "repos/test/repo/actions/workflows/release.yml/runs?head_sha=$SHA&branch=main&per_page=20")
    echo releases >>"$TEST_CALLS"
    if [ "$TEST_API_FAIL" = releases ]; then
      printf '999\r\n'
      exit 7
    fi
    [ "$TEST_EMPTY" = 1 ] && exit 0
    if [ "$TEST_MODE" = cancel ]; then printf '8\r\n7\r\n'; else printf '8\r\n'; fi
    ;;
  'repos/test/repo/actions/runs/8/jobs?per_page=100')
    echo jobs >>"$TEST_CALLS"
    if [ "$TEST_API_FAIL" = jobs ]; then
      printf 'completed/success\r\n'
      exit 7
    fi
    [ "$3" = --paginate ] && [ "$4" = --slurp ] && [ "$5" = --jq ]
    result=$(jq -r "$6" "$TEST_ROOT/jobs")
    printf '%s\r\n' "$result"
    ;;
  'repos/test/repo/releases/tags/v2099.1.1.1')
    echo assets >>"$TEST_CALLS"
    if [ "$TEST_API_FAIL" = assets ]; then
      printf 'unusable response'
      exit 7
    fi
    result=$(jq -r "$4" "$TEST_ROOT/release")
    printf '%s\r\n' "$result"
    ;;
  *)
    echo "Unexpected request: $2" >&2
    exit 9
    ;;
esac
