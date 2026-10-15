---
name: raise-pr
description: Ship the current local work as a GitHub PR end-to-end — ensure a feature branch, commit outstanding changes with a conventional message, push, then open a PR (ready for review by default) or update the existing one, and fill its body via the pr-description skill. Creates a PR when none exists and refreshes the body when one does. Reuses .claude/skills/raise-pr/create-pr.sh for the create step. The developer must say which task the PR is for when invoking it (e.g. `/raise-pr fix e2e VS Code version mismatch`); the skill uses that to pick only the files/changes belonging to that task for the commit and PR, and asks if no task is given. Use when someone says "open a PR", "create a PR", "update the PR", "ship this", "send for review", or "afv-pr"-style requests. Confirms before every mutating step; never merges and never flips a PR's draft/ready state without explicit confirmation.
---

# raise-pr

Take whatever is on the developer's machine right now and turn it into a reviewable PR against `main`, in one guided flow: branch → commit → push → open/update PR → description. It is the human-facing "ship this" companion to the automated pieces (`create-pr.sh`, `pr-description`, `breaking-change-analysis`).

**Confirm before mutating.** Committing, pushing, creating a PR, and editing a PR body are each shown-then-confirmed. Never commit or push silently. **Never** merge a PR, and never flip a PR's review state (draft↔ready), without an explicit ask. This skill only ever gets work _into review_, never _out of_ it.

**Reuses the primitives — does not reinvent them.** The create step calls `.claude/skills/raise-pr/create-pr.sh` (opens a ready-for-review PR by default — set `CREATE_PR_DRAFT=1` for a draft — and seeds the body markers). The body is written by the `pr-description` skill via the Skill tool. This skill is the orchestrator around them.

## Workflow

### Step 0 — Get the task

The developer names the task with the invocation, e.g. `/raise-pr fix e2e VS Code version mismatch` (see `ARGUMENTS` below). The task decides what goes into the commit and PR — only changes that belong to it.

- **Task given** → use it to scope Step 3's path list, the commit message, and the PR description.
- **No task given** → ask what the PR is for before doing anything else. Don't guess from the diff.

### Step 1 — Read the working state

```bash
BASE=main
BRANCH="$(git rev-parse --abbrev-ref HEAD)"
git status --short                                   # uncommitted work
git --no-pager diff --stat                           # unstaged
git --no-pager diff --cached --stat                  # staged
MB="$(git merge-base HEAD "$BASE" 2>/dev/null || true)"
[ -n "$MB" ] && git --no-pager log "$MB"..HEAD --oneline   # commits ahead of base
PR_NUMBER="$(gh pr list --head "$BRANCH" --state open --json number --jq '.[0].number // empty')"
```

From this, decide which of the cases below applies.

### Step 2 — Ensure a feature branch

- **On `main`/`master`/`develop` (or detached):** do not commit here. Propose a branch name and, on confirmation, create it: `git switch -c <branch>`. Naming follows the repo convention — `u/<user>/W-XXXXXXXX/<short-slug>` when a work item is known, else a descriptive `feat/<slug>`. Derive the slug and any `W-XXXXXXXX` from the staged/unstaged changes and recent commit messages; if no work item is found, ask rather than invent one.
- **Already on a feature branch:** keep it.

### Step 3 — Commit outstanding work

If `git status` shows uncommitted changes:

1. **Propose an explicit path list, scoped to the task.** List every change with `git status --porcelain=v1 -uall`. Read the diffs and pick only the paths that belong to the Step 0 task; group them by package/area. List the rest as "not part of this task — left out". If a file mixes task and non-task changes, say so and suggest the developer split it (don't stage hunks on your own). If it's unclear whether a change belongs, ask. Leave out by default, and call out, anything that looks unrelated or sensitive: `.env*`, `*.pem`, `*.key`, `*.p12`, `id_rsa*`, `.npmrc`, `*credentials*`, `*.log`, scratch/diagnostic files, and changes outside the branch's area. The developer confirms or edits the list.
2. **Stage only that list:** `git add -- <path> <path> …`. **Never** `git add -A`, `git add .`, `git add -u`, or `git commit -a`.
3. **Show the exact staged snapshot:** `git --no-pager diff --cached --name-status` and the full `git --no-pager diff --cached`.
4. **Scan the staged snapshot for secrets:**
   ```bash
   git --no-pager diff --cached -U0 | rg '^\+' | rg -n -i \
     -e '(api[_-]?key|secret|token|passw(or)?d|client[_-]?secret)["'"'"']?\s*[:=]\s*["'"'"'][^"'"'"'\s]{8,}' \
     -e 'BEGIN [A-Z ]*PRIVATE KEY' -e 'AKIA[0-9A-Z]{16}' -e 'gh[pousr]_[A-Za-z0-9]{30,}' -e 'xox[baprs]-[A-Za-z0-9-]{10,}'
   ```
   It checks added lines only, and only for value-shaped secrets (`key = "…"`, known token formats) — plain mentions of "token" or "secret" in prose don't trip it.
   Any hit → stop, show it, and let the developer unstage or confirm it's a false positive. Never commit past a hit on your own.
5. **Confirm that exact snapshot**, then propose the commit message (per the **commit conventions** below) and, on confirmation, `git commit -m "<message>"`. If the staged set changes after confirmation, repeat steps 3–5.

**Commit conventions (this repo):**

- **Single line.** One conventional-commit subject, no multi-line body — unless the developer explicitly asks for a body.
- **Shape:** `<type>(<scope>): <description> @W-XXXXXXXX@`
  - Types: `feat`, `fix`, `chore`, `refactor`, `test`, `docs`, `ci`.
  - Scopes: `core-sdk`, `viz-core`, `vscode-ext`, `metadata-visualizer-web`, `skills`, `git`, `repo` (or the dominant area changed).
- **Always mention the branch's work item.** Feature branches are named `u/<user>/W-XXXXXXXX/<slug>` — extract the `W-XXXXXXXX` segment and append it as `@W-XXXXXXXX@`:
  ```bash
  git rev-parse --abbrev-ref HEAD | grep -oE 'W-[0-9]{8}'
  ```
  If the branch has no `W-` segment, look in recent commit messages; if still none, ask the developer rather than inventing one.
- Subject line only (unless the developer explicitly asks for a body). No trailer, no `Co-Authored-By`.

If the tree is already clean and there are commits ahead of base, skip to Step 4.

If the tree is clean **and** there are no commits ahead of base, there is nothing to ship — say so and stop.

> Note: `git push` runs this repo's pre-push hook — the test suite (`npm run test -- --bail`). If it fails, report the failure and stop; do not bypass it.
>
> Docs are not gated on push. Before pushing, consider running the **`update-documentation`** skill to catch documentation drift from this branch's changes; it edits the docs of record unstaged for the developer to review and commit. Offer it, don't force it.

### Step 4 — Push

On confirmation, push and set upstream if needed:

```bash
git push -u origin "$BRANCH"
```

If the pre-push test hook fails, report exactly what happened and stop — do not force-push, do not disable the hook on your own.

### Step 5 — Open or update the PR

- **No open PR** → create one via the script (ready for review by default; it pushes if needed, prints the number, reuses an open PR if one raced in). Set `CREATE_PR_DRAFT=1` only if the developer asks for a draft:
  ```bash
  PR_NUMBER="$(.claude/skills/raise-pr/create-pr.sh "$BASE")"
  ```
- **Open PR exists** → reuse `PR_NUMBER`; do not create a second one.

Never flip an existing PR's draft/ready state here.

### Step 6 — Fill / refresh the description

Invoke the **`pr-description`** skill (Skill tool) for this branch/PR. It writes the body from the real diff and fills `.github/PULL_REQUEST_TEMPLATE.md`. It owns the `<!-- pr-agent:desc:start -->…<!-- pr-agent:desc:end -->` region and, on an existing PR, re-inserts the `<!-- breaking-change:start -->…<!-- breaking-change:end -->` region verbatim (it never edits or drops it; that region belongs to the breaking-change skill). For an existing PR this refreshes the body in place — no duplicate description.

### Step 7 — Report and hand off

Print the PR URL and a one-line summary of what was done (branch created?, commit sha, pushed, PR #, body written/refreshed). Then suggest the natural next step — the developer can run **`breaking-change-analysis`** to post breaking-change findings on the PR. Do not do it automatically.

## Rules

- Every mutating step (commit, push, PR create, body edit) is confirmed first. Default to showing, not doing.
- Stage an explicit, reviewed path list only — never blanket staging (`git add -A` / `.` / `-u`, `git commit -a`). Show the full staged diff and secret-scan it before every commit.
- Never merge, never flip a PR's draft/ready state, never force-push, never bypass hooks on your own initiative.
- One PR per branch — reuse the open one; never open a duplicate.
- Ground the commit message and description in the real diff; never invent a work item or a rationale. If the "why" isn't evident, ask.
- Reuse `.claude/skills/raise-pr/create-pr.sh` and the `pr-description` skill — don't reimplement PR creation or body generation here.

ARGUMENTS: $ARGUMENTS
