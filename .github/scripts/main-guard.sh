#!/usr/bin/env bash
# Free stand-in for branch protection (private repo on a free plan cannot use it).
# Runs after every push to main and opens an issue when the push broke the rules:
# not a merged PR, a force push, or a PR merged while its checks were red or unfinished.
# It cannot block anything; it only makes it visible.
#
# Env: GH_TOKEN, REPO (owner/name), SHA (the pushed head), FORCED (true|false),
#      ACTOR (who pushed), OWNER (assignee for the issue), DRY_RUN=1 to only print.
set -euo pipefail

problems=()

if [[ "${FORCED:-false}" == "true" ]]; then
  problems+=("Force push to \`main\` by ${ACTOR}. History may have been rewritten.")
fi

pr_info=$(gh api "repos/${REPO}/commits/${SHA}/pulls" \
  --jq "[.[] | select(.merged_at != null and .merge_commit_sha == \"${SHA}\")] | first // empty | \"\(.number) \(.head.sha)\"")

if [[ -z "${pr_info}" ]]; then
  problems+=("Commit ${SHA:0:7} reached \`main\` without a merged pull request (direct push by ${ACTOR}).")
else
  read -r pr_number pr_head <<<"${pr_info}"
  # Check runs on the PR's last commit; skip this workflow's own runs.
  runs=$(gh api "repos/${REPO}/commits/${pr_head}/check-runs?per_page=100" --paginate \
    --jq '.check_runs[] | select(.name != "Main guard") | "\(.status)|\(.conclusion)|\(.name)"')
  red=$(grep -E '\|(failure|cancelled|timed_out|action_required)\|' <<<"${runs}" | cut -d'|' -f3 || true)
  unfinished=$(grep -vE '^completed\|' <<<"${runs}" | cut -d'|' -f3 || true)
  if [[ -z "${runs}" ]]; then
    problems+=("PR #${pr_number} was merged with no checks at all on its last commit.")
  fi
  if [[ -n "${red}" ]]; then
    problems+=("PR #${pr_number} was merged while these checks were red: $(paste -sd, <<<"${red}").")
  fi
  if [[ -n "${unfinished}" ]]; then
    problems+=("PR #${pr_number} was merged before these checks finished: $(paste -sd, <<<"${unfinished}").")
  fi
fi

if [[ ${#problems[@]} -eq 0 ]]; then
  echo "main guard: ${SHA:0:7} came from a merged PR with green checks."
  exit 0
fi

body=$'The main guard found a push that skipped the team rules (CONTRIBUTING.md):\n\n'
for p in "${problems[@]}"; do body+="- ${p}"$'\n'; done
body+=$'\nCommit: '"https://github.com/${REPO}/commit/${SHA}"$'\n\n'
body+='Check the change, fix `main` with a new PR if needed, then close this issue.'

printf '%s\n' "${problems[@]}"
if [[ "${DRY_RUN:-0}" == "1" ]]; then
  echo "(dry run: no issue opened)"
  exit 0
fi

gh label create main-guard --repo "${REPO}" --color D62828 \
  --description "Push to main that skipped the rules" --force >/dev/null
gh issue create --repo "${REPO}" --title "main guard: rule broken in ${SHA:0:7}" \
  --label main-guard --assignee "${OWNER}" --body "${body}"
# Fail the run too, so it shows red in the Actions tab.
exit 1
