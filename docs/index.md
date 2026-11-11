---
sidebar_position: 1
slug: /
title: Metadata Visualizer
---

# Metadata Visualizer — Team Hub

Welcome. This is the single-stop onboarding and reference hub for the
**Salesforce Metadata Visualizer** — a VS Code extension (and headless web SDK)
that turns verbose Salesforce metadata files into interactive diagrams.

Salesforce metadata (FlexiPages, objects/fields, and more) ships as dense XML.
This project reads those files and renders them as diagrams you can actually
read — an ERD for a data model, a page layout for a FlexiPage — right inside
your editor.

Whether you just joined the team or you've been here a while, start here.

## What it is, in one picture

```mermaid
flowchart LR
  A["Salesforce metadata file<br/>(.object-meta.xml, .flexipage-meta.xml)"] --> B["Metadata Visualizer"]
  B --> C["Interactive diagram<br/>(ERD, page layout)"]
  B -. "loads renderers from" .-> D["salesforce-metadata-plugins<br/>(external npm package)"]
```

The core framework does not know how to draw any specific metadata type. That
knowledge lives in an **external plugins package** (`@salesforce/metadata-plugins`)
loaded at runtime. See [Architecture](architecture/overview.md) and
[Plugins](plugins/index.md) for the full story.

## New to the team? Start here

1. **[Get access](getting-started/request-access.md)** — the repos, npm scope, and channels you'll need.
2. **[Set up your environment](getting-started/setup.md)** — clone, install, build, and run the extension locally.
3. **[Understand the architecture](architecture/overview.md)** — the four packages, the dependency direction, and how the external plugins repo plugs in at runtime.

## Find what you need

| Section                                             | What's inside                                                                                       |
| --------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| [Getting Started](getting-started/index.md)         | Access requests, environment setup, first build, running the extension.                             |
| [Architecture](architecture/overview.md)            | Package layout, contracts, host↔plugin messaging, error handling, visualization modes, the web SDK. |
| [Features](features/index.md)                       | What the visualizer does today — the shipped plugins and extension capabilities.                    |
| [Plugins](plugins/index.md)                         | The external `salesforce-metadata-plugins` repo and how it interacts with this one.                 |
| [Agentic Development](agentic-development/index.md) | The in-repo agent workflow and agents, plus the optional agentiq workflow.                          |
| [Contributing](contributing/index.md)               | Branching, commits, CI gates, and the release pipeline.                                             |
| [Reference](reference/index.md)                     | Glossary, every VS Code setting, and links to canonical internal docs.                              |

:::note Internal
This site is Salesforce-internal. It links out to gated resources (Google Docs,
Slack, GUS) rather than duplicating them. Everything here is verified against the
current source in the repo — where an older doc and the code disagreed, the code won.
:::
