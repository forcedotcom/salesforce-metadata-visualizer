---
sidebar_position: 2
title: Request Access
---

# Request Access

This page lists everything a new team member needs access to, and how to ask for
each. Work top-to-bottom — most people need items 1–4 on day one.

:::note Internal links
The exact request forms and channels are internal. Where a link points to a
Google Doc, Slack channel, or GUS board, ask your onboarding buddy or EM for the
current URL — those are gated and rotate over time. This page tells you _what_ to
request and _why_; your buddy provides the _where_.
:::

## 1. Source repositories

You need read/write on two GitHub repos (both under `forcedotcom`):

| Repo                                                                                              | Why you need it                                                                                                               |
| ------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| [`salesforce-metadata-visualizer`](https://github.com/forcedotcom/salesforce-metadata-visualizer) | This repo — the framework, the VS Code extension, and the web SDK.                                                            |
| `salesforce-metadata-plugins`                                                                     | The external plugins repo — the per-metadata-type renderers (FlexiPage, Schema). Published as `@salesforce/metadata-plugins`. |

Request access through the standard GitHub org access process. You'll be added
to the team that owns both repos.

:::tip Clone them as siblings
Local development expects the two repos to sit **next to each other** in the same
parent folder. See [Environment Setup](setup.md).
:::

## 2. npm scope (`@salesforce`)

Publishing (and, in some phases, installing) packages under the `@salesforce`
npm scope requires membership in the scope. You only need this if you'll cut
releases; day-to-day development installs published versions from the public
registry.

Packages in play:

- `@salesforce/metadata-core-sdk` (from `packages/core-sdk`)
- `@salesforce/metadata-visualizer-core` (from `packages/framework`)
- `@salesforce/metadata-visualizer-web` (from `packages/visualizer-web-adapter`)
- `@salesforce/metadata-plugins` (the external plugins repo)

## 3. Marketplace publishers (release engineers only)

The VS Code extension publishes to two marketplaces. You need these only if you
run releases:

- **VS Code Marketplace** — publisher `salesforce`. Requires a `VSCE_PERSONAL_ACCESS_TOKEN`.
- **Open VSX** — requires an `IDEE_OVSX_PAT`.

These are managed as GitHub Actions secrets on the repo; you don't handle the
raw tokens yourself. See [Contributing → Release pipeline](../contributing/index.md).

## 4. Team channels & tracking

- **Slack** — the team channel for questions, demos, and design threads. Ask your buddy for the invite.
- **GUS** — the Scrum team and board where work items (`W-…`) live. Every PR references a work item (`@W-XXXXXXXX@`), so you need a GUS user before your first PR.

## 5. (Optional) Agentic development tooling

If you plan to use the optional [agentiq](../agentic-development/agentiq.md)
workflow, it needs the `sf` CLI authenticated to GUS, the `gh` CLI, and the Slack

- Google Workspace integrations. The in-repo agent workflow (the default) needs
  none of that — see [Agentic Development](../agentic-development/index.md).

## Checklist

- [ ] Added to both GitHub repos
- [ ] `@salesforce` npm scope (only if releasing)
- [ ] Marketplace publisher access (only if releasing)
- [ ] Slack channel joined
- [ ] GUS user + board access
- [ ] Local environment set up → [next page](setup.md)
