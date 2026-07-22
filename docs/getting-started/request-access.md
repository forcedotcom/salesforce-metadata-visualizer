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

## 1. Join the `forcedotcom` GitHub org

Both repos live in the open-source [`forcedotcom`](https://github.com/forcedotcom)
org, so the first step is joining that org — this gives you **read** on every
repo (enough to clone). Write access is a separate request (step 3).

**Steps:**

1. Make sure you have a **public GitHub profile** associated with your Salesforce
   email address. Create one if you don't.
   - :warning: `sfemu` (EMU) accounts **don't** work for this — you need a
     regular public GitHub account.
2. Request to join the `forcedotcom` org via the self-service flow at
   **[ospo.sfdc.sh/github_account](https://ospo.sfdc.sh/github_account)**:
   - Add/update your GitHub username → **Update**
   - Click **Join forcedotcom**

Once you've joined, you have read permission by default — you can explore and
clone any `forcedotcom` repo.

The two repos you need:

| Repo                                                                                              | Why you need it                                                                                                                             |
| ------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| [`salesforce-metadata-visualizer`](https://github.com/forcedotcom/salesforce-metadata-visualizer) | This repo — the framework, the VS Code extension, and the web SDK.                                                                          |
| [`salesforce-metadata-plugins`](https://github.com/forcedotcom/salesforce-metadata-plugins)       | The external plugins repo — the per-metadata-type renderers (FlexiPage, Schema, Agent Script). Published as `@salesforce/metadata-plugins`. |

:::warning Trouble joining `forcedotcom`?

- **Blocked before/after creating your public profile** — this usually means your
  Salesforce email is already tied to an existing **EMU account**. Two accounts on
  the same Salesforce email conflict and block the join. **Fix:** un-verify the
  Salesforce email address on the EMU account. _(The onboarding doc has an
  annotated screenshot of this conflict — see [Live docs](#live-docs).)_
- **`ospo.sfdc.sh/github_account` returns a 500** — same root cause (two
  conflicting accounts on one Salesforce email). **Fix:** check the `#opensource`
  Slack thread for the current workaround.
  :::

:::tip Clone them as siblings
Local development expects the two repos to sit **next to each other** in the same
parent folder. See [Environment Setup](setup.md).
:::

### Request write access

Joining `forcedotcom` only gives you **read**. To contribute (push branches, open
PRs), request **write** access to the plugins repo — and the visualizer repo if
you'll work on the framework — using the **"Plugins Write Access Request"**
workflow in the team's [Slack channel](#4-team-channels--tracking).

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

## Live docs

The canonical, always-current **"Metadata-Visualizer Plugins Onboarding"** Google
Doc has the full access-request walkthrough, including the annotated screenshot of
the EMU-account conflict and the latest self-service links. This site summarizes
it; when in doubt, that doc wins — ask your onboarding buddy for access.

## Checklist

- [ ] Joined the `forcedotcom` GitHub org (read access)
- [ ] Confirmed you can clone both repos
- [ ] Requested **write** access via the Slack workflow
- [ ] `@salesforce` npm scope (only if releasing)
- [ ] Marketplace publisher access (only if releasing)
- [ ] Slack channel joined
- [ ] GUS user + board access
- [ ] Local environment set up → [next page](setup.md)
