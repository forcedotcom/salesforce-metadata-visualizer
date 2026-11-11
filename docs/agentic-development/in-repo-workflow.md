---
sidebar_position: 2
title: In-Repo Workflow & Agents
---

# In-Repo Workflow & Agents

This is the **default** way the team ships features and fixes with Claude Code.
It lives entirely in this repo under `.claude/` — anyone with the Claude Code CLI
has it, no setup required. The canonical source is
[`.claude/WORKFLOW.md`](https://github.com/forcedotcom/salesforce-metadata-visualizer/blob/main/.claude/WORKFLOW.md);
this page summarizes it.

## The loop

Every change follows the same five phases, with **a human approving between each**:

```mermaid
flowchart LR
  I["0. Intake<br/><i>write the brief</i>"] --> P["1. Plan<br/><i>viz-planner</i>"]
  P --> B["2. Build<br/><i>viz-executor</i>"]
  B --> R["3. Review<br/><i>viz-reviewer / /review</i>"]
  R --> PR["4. PR<br/><i>/pr-description</i>"]
  R -. "findings" .-> B
```

### 0. Intake

Fill in [`.claude/templates/feature-intake.md`](https://github.com/forcedotcom/salesforce-metadata-visualizer/blob/main/.claude/templates/feature-intake.md).
Agent output quality is bounded by the brief — five minutes naming the outcome,
which of the four packages is involved, the contracts/invariants in play, and how
you'll know it works saves an hour of wrong-direction generation.

### 1. Plan → `viz-planner`

```
> Use the viz-planner subagent to plan: <paste your filled-in intake brief>
```

The planner (Sonnet; read + write to `.claude/specs/` only, no product code)
reads the code and your brief and writes a spec: files/packages touched,
dependency-direction and public-contract impact, the named tests that make the
change provably correct, and open questions. **Read and correct the spec** — far
cheaper than correcting code.

### 2. Build → `viz-executor`

```
> Use the viz-executor subagent to implement the approved spec in .claude/specs/<slug>.md
```

The executor (Opus; Read/Edit/Write/Grep/Glob/Bash) implements with tests, builds
the touched packages, runs `lint` / `typecheck` / the scoped `test:<pkg>` (and
`architecture.test` if an import boundary changed), and commits with Conventional
Commits. It does **not** push or open a PR.

### 3. Review → `viz-reviewer` or `/review`

```
> Use the viz-reviewer subagent to review the current diff
```

Read-only. It loads the canonical **`pr-review`** skill and scores the diff on
correctness, dependency direction/architecture, conventions, tests, security, and
performance, then fans out the read-only `pr-review-toolkit` analyzers as an
advisory pass. (`code-simplifier` is never run in review — it edits source,
breaking the read-only contract.) You can run `/review` yourself for the same
review without spawning an agent.

### 4. PR → `/pr-description`

```
> /pr-description
```

Drafts the PR body from the real diff against the PR template, proposes a
Conventional-Commit title with the GUS work item, and (only on your confirmation)
opens/updates the PR. **You** push and request human review.

## Follow-up changes are gated by risk, not phase

A follow-up (review feedback, a bug found while testing, a design tweak) is routed
by what it touches, not by whether it's the first commit or the tenth:

| The change is…                                                     | Route it through…                                                                      |
| ------------------------------------------------------------------ | -------------------------------------------------------------------------------------- |
| Cosmetic / copy / CSS / a doc comment — no logic, no contract      | Inline edit + the gates (`build:<pkg>`, `lint`, `typecheck`, `test:<pkg>`). No agents. |
| **Any logic, control-flow, or contract change** — even a one-liner | The `viz-reviewer` (step 3) before committing. Plan/Build too if non-trivial.          |

"Contract" = a `core-sdk` exported interface, the framework engine surface, the
web-adapter public API, the dependency-direction boundaries, or the host↔plugin
message protocol.

## The three layers

The in-repo workflow is **Layer 1**. Two optional accelerators run the _same_
loop with more autonomy:

| Layer                                                 | What it is                                                                       | When                                                                                  |
| ----------------------------------------------------- | -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| **1. Native subagents** (`.claude/agents/`)           | `viz-planner`, `viz-executor`, `viz-reviewer`. Plain Claude Code.                | **Default.** Day-to-day, you in the loop.                                             |
| **2. agentiq** (`.agentiq/`)                          | GUS-driven plan→build→review→PR via Agent Teams.                                 | You have a GUS work item and want a fuller autonomous run. See [agentiq](agentiq.md). |
| **3. claude-unleashed** (`.claude-unleashed/agents/`) | The same roles as `cu`-daemon agents (`mv-planner`/`mv-executor`/`mv-reviewer`). | Unattended / parallel / overnight runs.                                               |

Everything works with Layer 1 alone. The **contract is DRY**: the rules of record
live in `CLAUDE.md` + the package READMEs, the review rubric of record is the
`pr-review` skill, and mechanical enforcement is CI (`architecture.test`, lint,
typecheck, PR-title validation). Every agent points at those rather than keeping
private copies.

## What's in `.claude/`

- **`agents/`** — `viz-planner`, `viz-executor`, `viz-reviewer`.
- **`commands/`** — `/review`.
- **`skills/`** — `pr-description`, `pr-review` (the 6-dimension rubric), `update-changelog`.
- **`templates/`** — `feature-intake.md`.
- **`specs/`** — generated specs (e.g. the `web-adapter-light-theme` spec).
- **`settings.json`** — an **allow-list** of safe read/build/test commands so they run
  without prompting. There is no `deny` list and no hook; anything not listed
  (including `npm install`) still prompts — the intended supply-chain gate.

:::note Guardrails
Agents are told **not** to run never-exit / e2e commands (`npm run dev`, `watch`,
`automation-test`, `verify`) and **not** to push or open PRs — those stay
human-gated.
:::

Next: **[agentiq (Optional)](agentiq.md)**.
