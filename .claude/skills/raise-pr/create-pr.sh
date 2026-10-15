#!/usr/bin/env bash
#
# create-pr.sh — open a PR (ready for review) for the current branch.
#
# Used by the `raise-pr` skill when the developer confirms they want a PR but
# none exists yet for the current branch. It ONLY creates the PR (or reuses an
# already-open one) and prints its number on stdout — it writes no description
# and posts no comments. raise-pr then runs the `pr-description` skill to fill
# the body. Breaking-change analysis is a separate skill the developer runs.
#
# It seeds two marker-delimited regions in the body so the description and the
# breaking-change analysis have stable, idempotent anchors to update in place:
#   <!-- pr-agent:desc:start --> … <!-- pr-agent:desc:end -->    (pr-description owns)
#   <!-- breaking-change:start --> … <!-- breaking-change:end --> (breaking-change-analysis owns)
#
# Usage:  .claude/skills/raise-pr/create-pr.sh [base-branch]     (base default: main)
# Output: the PR number on stdout (nothing else on stdout).
#
# Never runs on main/master/develop/release/hotfix. Idempotent: if an open PR
# already exists for the branch, prints its number and exits 0.

set -euo pipefail

ROOT="$(git rev-parse --show-toplevel)"
cd "$ROOT"

BASE="${1:-main}"
REMOTE="origin"
BRANCH="$(git rev-parse --abbrev-ref HEAD)"

err() { printf 'create-pr: %s\n' "$*" >&2; }

# --- Preconditions ------------------------------------------------------------
command -v gh >/dev/null 2>&1 || { err "gh CLI not found"; exit 1; }
gh auth status >/dev/null 2>&1 || { err "gh not authenticated (run: gh auth login)"; exit 1; }

if [ "$BRANCH" = "HEAD" ]; then
  err "detached HEAD — checkout a feature branch first"; exit 1
fi
if printf '%s' "$BRANCH" | grep -Eq '^(main|master|develop|release/.*|hotfix/.*)$'; then
  err "refusing to open a PR from protected branch '$BRANCH'"; exit 1
fi

# --- Reuse an already-open PR -------------------------------------------------
PR_NUMBER="$(gh pr list --head "$BRANCH" --state open --json number --jq '.[0].number // empty' 2>/dev/null || true)"
if [ -n "$PR_NUMBER" ]; then
  err "reusing existing open PR #$PR_NUMBER for '$BRANCH'"
  printf '%s\n' "$PR_NUMBER"
  exit 0
fi

# --- Make sure the branch is on the remote ------------------------------------
LOCAL_SHA="$(git rev-parse HEAD)"
if ! LS_OUT="$(git ls-remote "$REMOTE" "refs/heads/$BRANCH" 2>&1)"; then
  err "git ls-remote failed for $REMOTE: $LS_OUT"; exit 1
fi
REMOTE_SHA="$(printf '%s' "$LS_OUT" | cut -f1)"
if [ "$REMOTE_SHA" != "$LOCAL_SHA" ]; then
  err "pushing '$BRANCH' to $REMOTE"
  git push -u "$REMOTE" "$BRANCH" >&2
fi

# --- Create the PR ------------------------------------------------------------
# Ready for review by default. Set CREATE_PR_DRAFT=1 to open it as a draft.
TITLE="$(git log -1 --pretty=%s)"
DRAFT_FLAG=()
[ "${CREATE_PR_DRAFT:-}" = "1" ] && DRAFT_FLAG=(--draft)
err "creating PR for '$BRANCH' (base: $BASE)$([ "${CREATE_PR_DRAFT:-}" = "1" ] && printf " [draft]"): $TITLE"
gh pr create \
  ${DRAFT_FLAG[@]+"${DRAFT_FLAG[@]}"} \
  --base "$BASE" \
  --head "$BRANCH" \
  --title "$TITLE" \
  --body "$(printf '%s\n' \
    '<!-- pr-agent:desc:start -->' \
    '_PR opened; description is being generated…_' \
    '<!-- pr-agent:desc:end -->' \
    '' \
    '<!-- breaking-change:start -->' \
    '_Breaking-change analysis pending…_' \
    '<!-- breaking-change:end -->')" >&2

PR_NUMBER="$(gh pr list --head "$BRANCH" --state open --json number --jq '.[0].number // empty')"
if [ -z "$PR_NUMBER" ]; then
  err "PR created but its number could not be found"; exit 1
fi
err "created PR #$PR_NUMBER"
printf '%s\n' "$PR_NUMBER"
