---
name: pr-description
description: Generate or update a PR description for the current branch following this repo's PULL_REQUEST_TEMPLATE.md. Analyzes the diff against the base branch, classifies which packages are affected, and fills in the template sections. Works for both single-package and monorepo layouts.
---

# PR Description

Generate a complete, accurate PR description for the current branch by analyzing the actual diff, then fill in `.github/PULL_REQUEST_TEMPLATE.md`. The goal is a description a reviewer can read in 30 seconds and understand _what_ changed, _why_, and _how to verify it_ — grounded in the real diff, never invented.

## Arguments

- `$ARGUMENTS` — Optional. The base branch to diff against (e.g., `main`). If omitted, default to `main`.

## Workflow

### Step 1: Determine the Diff Range

1. Get the current branch: `git branch --show-current`
2. Determine the base branch: use `$ARGUMENTS` if provided, otherwise `main`.
3. Find the merge base so the diff reflects only this branch's changes:

   ```bash
   git merge-base HEAD <base>
   ```

4. Produce the change set:

   ```bash
   git diff --stat <merge-base>..HEAD     # file-level overview
   git log <merge-base>..HEAD --oneline   # commit messages for intent
   ```

If there are no commits beyond the base, tell the user there is nothing to describe and stop.

### Step 2: Read the Actual Changes

1. Read the full diff for substantive files: `git diff <merge-base>..HEAD`
2. For large diffs, prioritize source files over lock files, generated files, and snapshots. **Skip** `package-lock.json`, build output, and `*.snap` for understanding intent — note them only if they signal a dependency bump worth mentioning.
3. Read changed source files in full when the diff alone is ambiguous. Do not guess at behavior — confirm it from the code.

### Step 3: Identify Affected Packages

This is a monorepo. Map changed file paths to packages for the "Packages Affected" checklist:

- `packages/core-sdk/` → `core-sdk`
- `packages/framework/` → `viz-core` (the framework package; checklist label is `viz-core`)
- `packages/visualizer-vscode-ext/` → `vscode-ext`

Files outside `packages/` (root config, `.github/`, `scripts/`) don't map to a package — mention them in the body but leave package boxes unchecked unless a package's source actually changed.

If the repo has no `packages/` directory (single-package repo such as `salesforce-metadata-plugins`), omit the "Packages Affected" section entirely.

### Step 4: Extract the Work Item

The PR title and template require a GUS work item in the form `@W-XXXXXXXX@`.

1. Look for a `W-` work item in commit messages and the current branch name.
2. If found, use it in the `@<GUS WI>@` placeholder.
3. If not found, leave the placeholder as `@<GUS WI>@` and flag to the user that they must fill it in — do not invent a work item number.

### Step 5: Compose the Description

Fill in every section of `.github/PULL_REQUEST_TEMPLATE.md`:

- **What does this PR do?** — 1-3 sentences, concrete. Describe the actual change, not the goal. Group related edits into one coherent statement.
- **Why is this change needed?** — The motivation. Pull from commit messages and code context. If the "why" isn't evident from the diff or commits, ask the user rather than inventing a rationale.
- **What issues does this PR fix or reference?** — The `@W-XXXXXXXX@` work item from Step 4.
- **Packages Affected** — Check only the boxes for packages whose source actually changed (Step 3).
- **Functionality Before / After** — Describe observable behavior change. If the change is internal-only (refactor, types, tests) with no user-visible effect, say so explicitly rather than leaving it blank or fabricating a UI change. Leave the `<gif>` placeholders for the user to fill if a visual is warranted.
- **Testing** — Describe how the change was or should be verified. Reference the repo's commands where relevant (`npm run verify`, `npm test`, `npm run automation-test`). If new tests were added, point to them.
- **Checklist** — Check "Tests pass locally" only if you have actually run and confirmed them this session; otherwise leave unchecked and note it. Check "No breaking changes" only if the diff confirms it.

**Writing rules:**

- Ground every statement in the diff or commits. Never describe a change you cannot point to in the code.
- Be concise. A reviewer skims — lead with the most important change.
- Match the conventional-commit type vocabulary already used in this repo (`feat`, `fix`, `chore`, `refactor`, `test`, `docs`, `ci`).
- Don't restate the template's HTML comments or instructional text in the output.

### Step 6: Output and Apply

**Preserve the breaking-change region.** An existing PR body may hold a region owned by the `breaking-change-analysis` skill:

```
<!-- breaking-change:start -->
…
<!-- breaking-change:end -->
```

When updating an existing PR body, read it first (`gh pr view <number> --json body --jq .body`). If that region exists, keep it verbatim, markers included. Re-insert it unchanged in the new body. Only replace content outside it. Never edit, reword, or drop it. If it is absent, don't add one. Your own content goes inside `<!-- pr-agent:desc:start -->…<!-- pr-agent:desc:end -->` when those markers exist.

1. Print the full rendered description to the user first so they can review it.
2. Then offer to apply it. Two paths — ask which the user wants if it's not obvious:
   - **Open a new PR:** if no PR exists for this branch yet, the user can create one with the generated body. If `gh` is available and the user confirms, you may run `gh pr create --title "<conventional title>" --body-file "$BODY_FILE"` — confirm the title and base branch with the user before running it.
   - **Update an existing PR:** if a PR already exists, the user can update its body. With confirmation, `gh pr edit <number> --body-file "$BODY_FILE"`. The body you pass must already include the preserved breaking-change region.
   - **Always pass the body as a file, never `--body "<description>"`.** The body is full of backtick code spans; inside a double-quoted shell string each one runs as a command. Write it with the Write tool to `BODY_FILE="$(mktemp)"`, pass `--body-file "$BODY_FILE"`, then `rm -f "$BODY_FILE"`.
3. **Never** create or edit a PR without explicit user confirmation. Default to just printing the description if the user hasn't asked you to push it.

### Step 7: Suggest a PR Title

Propose a conventional-commit PR title matching the repo format:

```
<type>(<scope>): <description> @W-XXXXXXXX@
```

- Types: `feat`, `fix`, `chore`, `refactor`, `test`, `docs`, `ci`
- Scopes: `core-sdk`, `viz-core`, `vscode-ext` (or the dominant area changed)
- Example: `feat(core-sdk): add metadata validation @W-12345678@`
