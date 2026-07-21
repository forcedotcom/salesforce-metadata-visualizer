---
description: Read-only review of the current salesforce-metadata-visualizer diff against the repo's CI gates and architecture invariants. Posts nothing — the human decides.
---

# /review

Runs the canonical **`pr-review`** skill once against the current diff and produces one ranked, severity-grouped
report — then adds a supplementary advisory pass (a small read-only agent fan-out) that never overrides the verdict.

## What to do

1. Determine the diff under review:
   - If a PR number/branch is given, use that PR's diff (`gh pr diff <n>` when available).
   - Otherwise default to the local branch diff: `git diff main...HEAD` (fall back to `git diff` for uncommitted
     work).
2. Invoke the **`pr-review`** skill (`.claude/skills/pr-review/SKILL.md`) against that diff. Follow its dimensions
   (correctness, dependency direction/architecture, repo conventions, tests, security/robustness, performance),
   verify each finding against the actual code, and group by severity.
3. Produce ONE ranked report: Blocking findings first (dependency-direction, platform-boundary, messaging-security),
   then Should-fix, then Nits, then the verdict line.
4. Run a **supplementary advisory pass**: dispatch the pr-review-toolkit READ-ONLY analyzer agents
   (`pr-review-toolkit:code-reviewer`, `pr-review-toolkit:pr-test-analyzer`, `pr-review-toolkit:silent-failure-hunter`,
   plus `comment-analyzer` / `type-design-analyzer` when applicable) as subagents scoped to the same diff, and append
   their findings in a separate advisory section. **Never** run `code-simplifier` (it edits source — this command is
   read-only). This pass is **advisory only**. If the plugin is unavailable, skip it and say so.

## Constraints

- **Read-only.** Do not edit source, do not commit, do not post PR comments. Surface findings; the human decides what
  to act on and posts nothing automatically.
- **Don't re-flag mechanical failures.** If `npm run lint`, `npm run typecheck`, or an `architecture.test` is already
  red on the diff, that is the tool's finding — don't restate it.
- **No coverage threshold exists here** — judge test adequacy qualitatively (name the uncovered branch/path), never
  by percentage.
