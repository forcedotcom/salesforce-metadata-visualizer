---
sidebar_position: 3
title: agentiq (Optional)
---

# agentiq (Optional)

agentiq is a **separate repo** that provides a heavier, spec-driven "Agent Teams"
workflow. It's an **optional accelerator** (Layer 2 of the
[in-repo workflow](in-repo-workflow.md#the-three-layers)) — reach for it when you
have a GUS work item and want a fuller autonomous run with worktree isolation, an
auto-opened PR, and GUS/Slack updates. Everything still works without it.

:::note Optional by design
The in-repo `.claude/` workflow is the default and is enough for almost all work.
agentiq is for when you want a more formal, spec-first process. Don't feel you
need it to be productive.
:::

## What it is

agentiq describes itself as an "AI-driven autonomous development platform using
Claude Code Agent Teams with Spec-Driven Development." It's an **orchestrator**
that manages work in _other_ repos (including this one) — it doesn't live inside
this repo beyond a small `.agentiq/` config folder.

## Core concepts

- **Spec notation** — requirements are tracked as `R#`, decisions as `D#`, open
  questions as `Q#`, and acceptance criteria as `AC#`.
- **Two human gates** —
  - **Gate 1: Release Plan Approval** (a Google Doc a human signs off).
  - **Gate 2: PR Merge** — always human. The agent never merges.
- **Seven agents** — product-manager (Opus), architect (Opus), scrum-master
  (Sonnet), developer (Opus/Sonnet), reviewer (Opus), researcher (Sonnet),
  doc-writer (Sonnet).

## How it maps onto this repo's loop

agentiq's agent roles are built into the plugin and **cannot** be swapped for the
`.claude/agents/` subagents. Instead it injects this repo's context into its fixed
agents the way `CLAUDE.md` is injected — pointed at the same canonical sources
(`CLAUDE.md`, the package READMEs, the `pr-review` skill) via
`.agentiq/team.yaml`'s `domain_references`. So the _rules_ are shared even though
the _engines_ differ.

## Setup

One-time, per developer:

```bash
cp .agentiq/user.yaml.example .agentiq/user.yaml   # fill in your GUS id + branch prefix
export CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS=1
# sf authed to the GUS org, gh authed, agentiq plugin installed
```

`.agentiq/team.yaml` is filled once by the team lead. Notable fields:

- `default_base_branch: main`
- `validation_command: npm run lint && npm run typecheck && npm test`
- `compute_budget` — trivial/small → Sonnet, medium/large → Opus
- `domain_references` — `[./README.md, ./CLAUDE.md]`
- `lifecycle` — `max_concurrent_agent_stories: 3`, `sprint_duration_weeks: 2`

`.agentiq/user.yaml` and runtime state are gitignored.

:::warning Redact IDs
`team.yaml` carries IDs (`team_id`, `agent_user_id`, Slack channel IDs, etc.).
Don't paste those into this (or any) doc — they're environment-specific.
:::

## Running it

```bash
> /agentiq-run W-XXXXXXXX             # guided
> /agentiq-run W-XXXXXXXX --autonomous
```

agentiq creates a worktree, runs its Developer+Reviewer team, validates with the
team's `validation_command`, opens a PR, and updates GUS/Slack. It never merges —
that's Gate 2, always human.

Other commands: `/agentiq-engage`, `/agentiq-tick`, `/agentiq-setup`,
`/agentiq-status`, `/agentiq-resume`, `/agentiq-drain`, `/agentiq-cleanup`,
`/agentiq-converge`, `/agentiq-spec`, `/agentiq-report`. All require
`CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS=1`.

## When to use which

- **Quick fix / feature, you at the keyboard** → the [in-repo workflow](in-repo-workflow.md) (Layer 1). Default.
- **A GUS work item you want run fairly autonomously, with a PR + GUS/Slack updates** → agentiq (Layer 2).
- **Many items overnight / off your machine** → claude-unleashed (Layer 3).
