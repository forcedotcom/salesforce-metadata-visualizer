# Building features with AI in salesforce-metadata-visualizer

This is the **one** workflow anyone on the team follows to ship a feature or fix with Claude Code. It is designed for
a monorepo in active development: small, fast, and self-correcting.

The loop is always the same — **Intake → Plan → Build → Review → PR** — with a human approving between each phase.
What changes is only _which engine_ runs it.

---

## Three layers (pick by how much autonomy you want)

| Layer                                                 | What it is                                                                                                            | When to use                                                                                           | Setup cost                             |
| ----------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- | -------------------------------------- |
| **1. Native subagents** (`.claude/agents/`)           | `viz-planner`, `viz-executor`, `viz-reviewer`. Plain Claude Code — anyone with the CLI has them.                      | **Default.** Day-to-day features and fixes, interactively, with you in the loop between phases.       | None — works out of the box.           |
| **2. agentiq** (`.agentiq/`)                          | A GUS-driven plan→build→review→PR pipeline run by Claude Code Agent Teams.                                            | When you have a **GUS work item** and want a fuller autonomous run (worktree, PR, GUS/Slack updates). | One-time team + per-dev setup (below). |
| **3. claude-unleashed** (`.claude-unleashed/agents/`) | The same roles as `cu`-daemon agents (`mv-planner`, `mv-executor`, `mv-reviewer`) for **unattended / parallel** runs. | Running many items overnight, or off your machine. Power-user overlay.                                | Install the `cu` CLI.                  |

> Layers 2 and 3 are optional accelerators. **Everything works with Layer 1 alone.** The contract (the repo rules) is
> the same across all three — see "The contract is DRY" below.

---

## The loop

### 0. Intake — write the brief (the single biggest quality lever)

Agent output quality is bounded by the brief. Before invoking anything, fill in
[`.claude/templates/feature-intake.md`](templates/feature-intake.md). Five minutes here saves an hour of
wrong-direction generation. A good brief names: the **outcome**, **which of the four packages** is involved, the
**contract/invariants in play**, and **how you'll know it works**.

### 1. Plan

```
> Use the viz-planner subagent to plan: <paste your filled-in intake brief>
```

The planner reads the code + your brief and writes a spec to `.claude/specs/<slug>.md`: files/packages touched,
dependency-direction and public-contract impact, the **named tests** that make the change provably correct, and open
questions. **Read the spec.** Correct it now — it's far cheaper than correcting code.

### 2. Build

```
> Use the viz-executor subagent to implement the approved spec in .claude/specs/<slug>.md
```

It implements with tests, builds the touched packages + upstreams, runs `lint` / `typecheck` / the scoped
`test:<pkg>` (and the relevant `architecture.test` if an import boundary changed), and commits to your branch with
Conventional Commits. It does **not** push or open a PR.

### 3. Review

```
> Use the viz-reviewer subagent to review the current diff
```

Read-only. It loads the canonical **`pr-review`** skill and scores the diff against the repo's dimensions
(correctness, dependency direction/architecture, conventions, tests, security, performance), then fans out the
`pr-review-toolkit` READ-ONLY analyzers (`code-reviewer`, `pr-test-analyzer`, `silent-failure-hunter`, and
`comment-analyzer` / `type-design-analyzer` when applicable) as a separate **advisory** section. `code-simplifier`
is **never** run in review — it edits source, breaking the read-only contract.

Feed real findings back to the executor; ignore noise. (You can also run `/review` yourself for the same review
without spawning an agent.)

### 4. PR

```
> /pr-description
```

Drafts the PR body from the real diff against `.github/PULL_REQUEST_TEMPLATE.md`, proposes a Conventional-Commit
title with the GUS work item, and (only on your confirmation) opens/updates the PR. **You** push and request human
review. CI — Code Quality (lint + typecheck), Unit Tests (Linux + Windows), Build, and PR-title validation — is the
bypass-proof gate.

### Iterations & follow-up changes (after the first PR)

A follow-up change — review feedback, a bug found while testing, a design tweak on an open PR — is governed by
**risk, not by whether it's the first commit or the tenth.** Decide by what the change touches:

| The change is…                                                           | Route it through…                                                                                |
| ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------ |
| Cosmetic / copy / CSS values / a doc comment — **no logic, no contract** | Inline edit + the gates (`build:<pkg>`, `lint`, `typecheck`, `test:<pkg>`). No agents needed.    |
| **Any logic, control-flow, or contract change** — even a one-liner       | The **viz-reviewer** (step 3) before you commit. Plan/Build (steps 1–2) too if it's non-trivial. |

"Contract" means anything a reviewer audits: a `core-sdk` exported interface (consumed by the external plugins repo),
the framework engine surface, the web-adapter public API, the dependency-direction boundaries, the host↔plugin
message protocol, or the `onDataUpdate` / `getPluginData` guards.

**Why the rule is risk-based, not phase-based.** The most common way an agentic workflow decays is "the first commit
was reviewed, so the follow-ups ride along unreviewed" — logic accretes behind a PR that _looks_ reviewed. The
reviewer is read-only and reads working-tree state, so routing a follow-up through it is cheap — when in doubt, route
it.

---

## The same loop with agentiq (Layer 2)

One-time, per developer:

```
cp .agentiq/user.yaml.example .agentiq/user.yaml   # then fill in your GUS id + branch prefix
# Ensure CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS=1 is set, and sf/gh are authed (see SETUP below).
```

Then, per work item:

```
> /agentiq-run W-XXXXXXX            # guided
> /agentiq-run W-XXXXXXX --autonomous
```

agentiq creates a worktree, runs its Developer+Reviewer team, validates with the team's `validation_command`
(`npm run lint && npm run typecheck && npm test`), opens a PR, and updates GUS/Slack.

**How agentiq gets the repo rules.** agentiq's agent roles are built into the plugin and cannot be swapped for the
`.claude/agents/` subagents. Instead it injects this repo's context into its fixed agents the way `CLAUDE.md` is
injected. Point it at the same canonical sources (`CLAUDE.md`, the package READMEs, the `pr-review` skill) via
`.agentiq/team.yaml`'s `domain_references`. (An optional `.agentiq/specs/constitution.md` + `.agentiq/context/` can
restate the invariants for a tighter binding — not yet added in this repo; add them if agentiq runs drift from the
native-subagent behavior, and keep them in sync with `CLAUDE.md`.)

---

## The contract is DRY (why drift won't creep back)

The repo's rules live in **canonical sources**, and every agent points at them rather than re-stating them:

- **Rules of record:** root [`CLAUDE.md`](../CLAUDE.md) + each package `README.md`
  (`packages/{core-sdk,framework,visualizer-vscode-ext,visualizer-web-adapter}/README.md`).
- **Review rubric of record:** [`.claude/skills/pr-review/SKILL.md`](skills/pr-review/SKILL.md). The `/review`
  command, the `viz-reviewer` subagent, and `.claude-unleashed/agents/mv-reviewer.yaml` all defer to it — they do not
  keep private copies. The supplementary advisory pass (the `pr-review-toolkit` read-only analyzers,
  `code-simplifier` excluded) is referenced, not re-specified.
- **Mechanical enforcement (CI, bypass-proof):** the dependency-direction boundaries are `architecture.test` in each
  package (`src/__tests__/architecture.test.ts`); lint + typecheck are the Code Quality gate; the BSD-3-Clause header
  and ESM/CommonJS rules are eslint-enforced; PR-title/work-item format is validated by `validate-pr.yml`. There is
  **no coverage threshold** — tests are judged qualitatively in review.
- **claude-unleashed's copy:** `.claude-unleashed/agents/mv-*.yaml` restate the same gates for the `cu` daemon.

When a rule changes, change the canonical source (and, for a rubric change, the `pr-review` skill) **in the same PR**.

---

## Setup reference

- **Native subagents (Layer 1):** nothing. They live in `.claude/agents/` and are picked up automatically. `/review`
  and `/pr-description` are in `.claude/commands/` and `.claude/skills/`.
- **agentiq (Layer 2):** `CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS=1`; `sf` authed to the GUS org (`gus_target_org: gus`
  in `.agentiq/team.yaml`); `gh` authed; the agentiq plugin installed. Team lead fills `.agentiq/team.yaml` once;
  each dev copies `user.yaml.example` → `user.yaml`. `.agentiq/user.yaml` and runtime state are gitignored.
- **claude-unleashed (Layer 3):** the `cu` CLI installed locally; agents in `.claude-unleashed/agents/`.

---

## Guardrails baked in

- **`.claude/settings.json`** allow-lists the repo's safe read/build/test commands (scoped `npm run build:*` /
  `lint` / `typecheck` / `test:*`, `npx jest`/`tsc`/`eslint`, read-only `git`/`gh`, `ls`/`cat`) so they run without
  prompting. It is an allow-list only — there is no `deny` list and no hook. Anything not on the list (including
  `npm install`) still prompts for approval, which is the intended supply-chain gate: dependency changes are a human
  decision.
- Agents are told **not** to run never-exit / e2e commands (`npm run dev`, `watch`, `automation-test`, `verify`) and
  **not** to push or open PRs — those stay human-gated.
