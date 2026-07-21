---
sidebar_position: 3
title: Environment Setup
---

# Environment Setup

This gets you from a fresh clone to the extension running in a VS Code Extension
Development Host. It takes about 15 minutes on a warm npm cache.

## Prerequisites

| Tool    | Version       | Notes                                             |
| ------- | ------------- | ------------------------------------------------- |
| Node.js | **>= 22**     | Enforced by `engines` in the root `package.json`. |
| npm     | **>= 9**      | Ships with Node 22.                               |
| VS Code | **>= 1.86.0** | The extension's `engines.vscode`.                 |
| Git     | any recent    | —                                                 |

:::warning Node 22, not 18
Some older docs mention Node 18. The root `package.json` requires **Node 22** —
that is authoritative. There is no `.nvmrc`, so set your version manager to 22
manually.
:::

## 1. Clone both repos as siblings

Local development builds the plugins repo from source and expects it **next to**
the visualizer repo in the same parent folder:

```bash
mkdir metadata-visualizer && cd metadata-visualizer
git clone https://github.com/forcedotcom/salesforce-metadata-visualizer.git
git clone https://github.com/forcedotcom/salesforce-metadata-plugins.git
```

Your layout should look like:

```
metadata-visualizer/
  salesforce-metadata-visualizer/   ← this repo
  salesforce-metadata-plugins/      ← the external plugins repo
```

## 2. Install dependencies

From the visualizer repo root:

```bash
cd salesforce-metadata-visualizer
npm install
```

This is an npm-workspaces monorepo (`packages/*`). `npm install` at the root
installs and links all four packages together. The `prepare` script runs `husky`
to install the git hooks (commit-msg, pre-commit, pre-push).

## 3. Build in dependency order

The packages must build in strict order because each depends on the previous:

```mermaid
flowchart LR
  A[core-sdk] --> B[plugins<br/>external repo]
  B --> C[framework<br/>viz-core]
  C --> D[vscode-ext]
  C --> E[web-adapter]
```

The simplest path is the root build, which respects workspace dependency order:

```bash
npm run build
```

If you're iterating on the plugins repo too, build it there (`npm run build` in
`salesforce-metadata-plugins`) between the core-sdk and framework builds. The
web adapter's build step copies the plugins' compiled React UI into its own
`dist/` — so the plugins repo must be built first for the web adapter bundle to
contain current plugin assets.

Per-package builds are also available:

```bash
npm run build:core-sdk
npm run build:framework
npm run build:visualizer
npm run build:web
```

## 4. Run the extension

1. Open the `salesforce-metadata-visualizer` folder in VS Code.
2. Press **F5** (launch config **"Run Visualizer Extension"** from `.vscode/launch.json`).
3. A second VS Code window opens — the **Extension Development Host**.
4. In that window, open an SFDX project (one containing `sfdx-project.json` — the
   extension's activation event is `workspaceContains:sfdx-project.json`).
5. Open a supported metadata file:
   - `*.object-meta.xml` or `*.field-meta.xml` → **Schema (Data Model)** visualizer
   - `*.flexipage-meta.xml` → **FlexiPage** visualizer
6. The visualization opens in a side panel next to the file (default **Pro Code**
   mode).

:::note Extension dependency
The extension declares `salesforce.salesforcedx-vscode-core` as an
`extensionDependency`, so VS Code installs the Salesforce Extensions core when
you install this one. In the Development Host it's already available.
:::

## 5. Verify your setup

Run the full CI check locally before your first PR:

```bash
npm run verify     # lint + typecheck + build + test + automation-test
```

Or run the pieces individually:

```bash
npm run lint
npm run typecheck
npm test
```

## Common commands

| Command                             | What it does                                                 |
| ----------------------------------- | ------------------------------------------------------------ |
| `npm run build`                     | Build all packages in dependency order.                      |
| `npm test`                          | Run all Jest tests (multi-project).                          |
| `npm run test:core-sdk`             | Test one package (also `:framework`, `:visualizer`, `:web`). |
| `npm run lint` / `npm run lint:fix` | ESLint across the repo.                                      |
| `npm run typecheck`                 | TypeScript check across all packages.                        |
| `npm run dev`                       | Watch mode across packages.                                  |
| `npm run verify`                    | Full local CI gate.                                          |

## Troubleshooting

- **"Cannot find module `@salesforce/metadata-plugins`"** — build the plugins repo, and confirm it's a sibling folder.
- **Extension doesn't activate** — the open folder must contain `sfdx-project.json`.
- **No visualization for a file** — confirm the file matches a supported pattern (see step 4). Only FlexiPage and Schema are shipped today; see [Features](../features/index.md).
- **Git hook rejects a commit** — commits must follow [Conventional Commits](../contributing/index.md); the pre-push hook runs the test suite.

Next: **[Architecture Overview](../architecture/overview.md)**.
