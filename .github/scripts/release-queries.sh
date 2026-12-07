#!/bin/sh
# GitHub queries shared by the release controller, using gh's built-in jq.
repo=$GITHUB_REPOSITORY

api() {
  retry_delay=10
  for attempt in 1 2 3 4; do
    # Failed requests can print response bodies; only successful stdout is usable.
    if response=$(gh api "$@"); then
      printf '%s\n' "$response" | tr -d '\015'
      return 0
    fi
    [ "$attempt" = 4 ] && return 1
    echo "GitHub API call failed, try $((attempt + 1)) of 4 in ${retry_delay}s." >&2
    sleep "$retry_delay"
    retry_delay=$((retry_delay * 2))
  done
}

runs() { # workflow filter: trusted main push/manual runs of this exact source
  api "repos/$repo/actions/workflows/$1/runs?head_sha=$SHA&branch=main&per_page=20" \
    --jq "[.workflow_runs[] | select(.event == \"push\" or .event == \"workflow_dispatch\")] | sort_by(-.id) | $2"
}

job() { # Require every matching legacy or reusable matrix leg to finish successfully.
  api "repos/$repo/actions/runs/$1/jobs?per_page=100" --paginate --slurp --jq \
    "[.[] | .jobs[] | select(.name == \"$2\" or .name == \"$2 / $2\" or
      (.name | startswith(\"$2 (\")) or (.name | startswith(\"$2 / $2 (\")))] |
      if length == 0 then \"missing\" elif any(.[]; .status != \"completed\") then \"pending\"
      elif all(.[]; .conclusion == \"success\") then \"completed/success\"
      else \"completed/\" + (map(select(.conclusion != \"success\"))[0].conclusion // \"-\") end"
}

current_checks() {
  runs "$CHECKS_WORKFLOW" '.[0] | if . == null then "none" elif .status != "completed" then "pending" else .conclusion end'
}
