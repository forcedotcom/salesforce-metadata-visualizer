# Salesforce Metadata Visualizer

> 🚀 A powerful Salesforce Metadata Visualizer Framework for visualizing Salesforce metadata with interactive diagrams. Currently supports VS Code Extension.

[![TypeScript](https://img.shields.io/badge/TypeScript-5.0-blue)](https://www.typescriptlang.org/)
[![VS Code](https://img.shields.io/badge/VS%20Code-1.86+-blue)](https://code.visualstudio.com/)
[![Node](https://img.shields.io/badge/Node.js-18+-green)](https://nodejs.org/)

## 📖 Overview

Salesforce Metadata Visualizer is a comprehensive monorepo containing a **platform-agnostic framework** and a **VS Code extension** for visualizing Salesforce metadata. It provides interactive, real-time visualizations of registered Salesforce Metadata Types.

### ✨ Key Features

#### 🎯 Framework Capabilities

- 🔌 **Plugin-Based Architecture** - Extensible framework that discovers and registers metadata visualizers dynamically
- 🌐 **Platform Agnostic** - Core framework works across VS Code, CLI tools, browsers, and other environments
- 📦 **Modular Design** - Clean separation between parsers, renderers, and platform adapters
- ✅ **Contract Enforcement** - Framework validates plugin metadata and structure at load time
- 🎨 **React-Based Visualizations** - Plugins can build React UIs that are automatically detected and rendered
- 🔄 **Multiple Visualization Modes** - Supports different display modes (Easy Mode, Pro Code Mode) configurable per platform
- 🧩 **Type-Safe SDK** - Full TypeScript support with comprehensive type definitions

#### 💎 Current Visualizations

- 📊 **Registered Metadata Types** - Displays all registered visualizers for Objects, Flows, Lightning Pages, and Permission Sets
- 🔷 **Interactive Previews** - Side by side or full screen visualization panels based on selected mode
- 🖱️ **Rich Interactions** - Click, zoom, and pan through complex metadata structures
- 🎨 **Professional Rendering** - Modern dark theme with syntax highlighting and color-coded elements
- 🔄 **Live Updates** - Real time refresh when metadata files are saved

## 🏗️ Repository Structure

This is a **monorepo** containing the framework and VS Code extension:

```
salesforce-metadata-visualizer/       # This monorepo
├── packages/
│   ├── core-sdk/                     # Core SDK (foundation)
│   │   ├── src/                      # TypeScript source
│   │   │   ├── sdk/
│   │   │   │   ├── contracts/       # Plugin contracts (IVisualizationPlugin, etc.)
│   │   │   │   ├── abstractions/    # Platform abstractions (IPlatformContext, etc.)
│   │   │   │   └── react/           # React utilities (HtmlVizGenerator)
│   │   │   └── index.ts
│   │   ├── dist/                     # Compiled output
│   │   └── package.json
│   ├── framework/                    # Platform-agnostic core framework
│   │   ├── src/                      # TypeScript source
│   │   │   ├── core/
│   │   │   │   ├── PluginManager.ts    # Plugin loading and registration
│   │   │   │   └── VisualizationEngine.ts  # Visualization orchestration
│   │   │   └── index.ts
│   │   ├── dist/                     # Compiled output
│   │   └── package.json
│   └── visualizer-vscode-ext/         # VS Code extension
│       ├── src/                      # Extension source
│       │   ├── extension.ts          # Extension entry point
│       │   ├── activation/           # Command and listener registration
│       │   ├── adapters/             # VS Code platform adapters
│       │   └── visualization/       # VS Code-specific visualization logic
│       ├── dist/                     # Webpack bundle
│       └── package.json
└── package.json                       # Workspace root (workspaces: ["packages/*"])
```

### 📦 Packages in This Monorepo

- **[Core SDK](packages/core-sdk/)** (`@salesforce/metadata-core-sdk`)
  - Foundation SDK with plugin contracts (`IVisualizationPlugin`, `IMetadataParser`)
  - Platform abstractions (`IPlatformContext`, `IFileSystem`, `ILogger`)
  - React utilities (`HtmlVizGenerator` for React-based visualizations)
  - Type definitions (`MetadataPluginInfo`, `ValidationResult`, etc.)

- **[Framework](packages/framework/)** (`@salesforce/metadata-visualizer-core`)
  - Core visualization engine (`VisualizationEngine`)
  - Plugin management (`PluginManager` - loads and validates plugins)
  - Platform-agnostic visualization orchestration
  - Depends on: `core-sdk`

- **[VS Code Extension](packages/visualizer-vscode-ext/)**
  - VS Code extension implementation
  - Platform adapters (VS Code file system, logger, webview management)
  - Visualization mode management (Easy Mode, Pro Code Mode)
  - Depends on: `framework`, `core-sdk`

### 🔌 Related Repository (Separate)

- **[Plugins](https://github.com/forcedotcom/salesforce-metadata-plugins)** (`@salesforce/metadata-plugins`)
  - Plugin implementations (Object, Flow, Flexipage, PermissionSet visualizers)
  - Each plugin implements `IVisualizationPlugin` interface
  - Plugins can include React UIs for rich visualizations
  - Bundled into the extension during build

## 🏛️ Architecture

### Dependency Flow

```
VS Code Extension
    ├──→ Framework (VisualizationEngine, PluginManager) [direct]
    │       ↓
    │   Core SDK (Contracts, Abstractions) [transitive]
    │       ↑
    └──→ Core SDK (direct - for platform abstractions)
            ↑
    Plugins (Implement IVisualizationPlugin)
```

**Note:** VS Code Extension has:

- **Direct dependency** on Framework (`@salesforce/metadata-visualizer-core`)
- **Direct dependency** on Core SDK (`@salesforce/metadata-core-sdk`) to implement platform abstractions (`IPlatformContext`, `IFileSystem`, `ILogger`)
- Framework also depends on Core SDK

### Plugin Contract

All plugins must implement `IVisualizationPlugin`:

```typescript
interface IVisualizationPlugin<TData = any> {
  /**
   * Get plugin metadata (mandatory hook)
   * Framework calls this during plugin registration
   */
  getMetadataPluginInfo(): MetadataPluginInfo;

  /**
   * Parser for extracting structured data (required)
   */
  parser: IMetadataParser<TData>;

  /**
   * Check if plugin can handle file (required)
   */
  canHandle(filePath: string): boolean;

  /**
   * Initialize plugin (required)
   */
  initialize(context: IPlatformContext): Promise<void>;

  /**
   * Dispose resources (optional)
   */
  dispose?(): void;
}
```

**Note**: Rendering is handled automatically by the framework. The framework auto-detects React builds by checking for `ui/` directory in plugin build outputs.
}

```

### Metadata Contract Enforcement

The framework enforces plugin metadata requirements:

- ✅ `metadata.id` must match plugin folder name
- ✅ All required fields validated (`id`, `name`, `author`, `filePatterns`)
- ✅ TypeScript enforces plugin structure (`parser`, `canHandle`, etc.)
- ✅ Validation happens at plugin load time with clear error messages

### Visualization Flow

```

1. User opens metadata file
   ↓
2. Framework finds plugin via canHandle()
   ↓
3. Plugin parses XML → structured data
   ↓
4. Framework auto-detects React build in ui/ directory
   ↓
5. Framework generates HTML using HtmlVizGenerator (injects data into React HTML)
   ↓
6. Framework displays HTML in VS Code webview

````

**Rendering**: The framework automatically handles rendering.. Instead, the framework detects React builds and uses `HtmlVizGenerator` to inject plugin data.

## 🚀 Getting Started

For local development setup, installation instructions, build procedures, and development workflows, please see the **[DEVELOPMENT.md](./DEVELOPMENT.md)** guide.

### Quick Build

```bash
# Install dependencies
npm install

# Build all packages (handles dependencies automatically)
npm run build

# Or build individually (in correct order)
npm run build:core-sdk      # 1. Build SDK first
npm run build:framework     # 2. Build framework
npm run build:visualizer    # 3. Build extension
````

### Development

```bash
# Watch mode for all packages
npm run watch

# Run tests
npm test

# Lint and format
npm run lint
npm run format
```

## 📚 Package Documentation

- **[Core SDK README](packages/core-sdk/README.md)** - SDK contracts and utilities
- **[Framework README](packages/framework/README.md)** - Framework API and usage
- **[Extension README](packages/visualizer-vscode-ext/README.md)** - VS Code extension details

## 🔧 Key Concepts

### Plugin Metadata

Plugins provide metadata via `getMetadataPluginInfo()` hook:

```typescript
{
  id: 'object',              // Must match folder name!
  name: 'Object Visualizer',
  description: 'Visualizes Salesforce Objects',
  author: 'Object Team',
  filePatterns: ['.object-meta.xml']
}
```

### React-Based Visualizations

Plugins can build React UIs with automatic platform integration:

1. Create React app in `src/plugins/<id>/ui/`
2. Build with Vite (configured in `vite.config.ts`)
3. Framework auto-detects React builds in `dist/plugins/<id>/ui/`
4. Use `HtmlVizGenerator` from SDK to inject plugin data

#### Platform Styles & Theme Integration

Framework provides VS Code theme integration:

- **Automatic CSS injection**: Platform CSS links injected into plugin HTML during build
- **Theme synchronization**: React UIs adapt to VS Code Light, Dark, and High Contrast themes
- **Design system**: Design tokens available via `@salesforce/metadata-core-sdk/design-system`

### Platform Abstractions

Framework uses platform abstractions for portability:

- `IPlatformContext` - Provides file system, logger, React builds path
- `IFileSystem` - Platform-agnostic file operations
- `ILogger` - Platform-agnostic logging

## 🧪 Testing

```bash
# Run all tests
npm test

# Run framework tests
npm run test:framework

# Run extension tests
npm run test:visualizer

# Run with coverage
npm run test -- --coverage
```

## 🤖 Claude Skills

This repo ships [Claude Code](https://claude.com/claude-code) skills in `.claude/skills/`. A skill is a written, step-by-step procedure that Claude follows when you ask for the matching task, so the work is done the same way every time and reports what it did. Open the repo in Claude Code and either type the slash command (for example `/raise-pr fix the e2e version mismatch`) or describe the task in plain words ("run the checks on my change").

> **Note:** skills with a PR link in the catalog are in open pull requests and appear in `.claude/skills/` only once that PR merges. Remove the links as each one lands. Skills with no link are already on `main`.

### Which skill do I need?

```mermaid
flowchart TD
    A[What are you doing?] --> B[Writing a change]
    A --> C[Reviewing a change]
    A --> D[Shipping a release]
    B --> B1[Check it: verify]
    B --> B2[See it run: dev-host]
    B --> B3[Test the seams: engine-e2e]
    B --> B4[Open the PR: raise-pr, gus-wi]
    C --> C1[Review a PR: pr-review]
    C --> C2[Audit the repo: audit]
    D --> D1[Package a VSIX: vsix]
    D --> D2[Smoke test it: qe]
    D --> D3[Cut the release: release]
    D --> D4[Fix stale pins: deps-sync]
    D --> D5[Learn from it: release-retro]
```

### Skill catalog

| Skill | Use it when | What you get | Changes anything? | PR |
|---|---|---|---|---|
| `verify` | You edited core-sdk or framework and plugin worktrees are linked | A pass/fail matrix: typecheck and tests, with core-sdk's dist rebuilt before plugins are checked | No source edits | [#179](https://github.com/forcedotcom/salesforce-metadata-visualizer/pull/179) |
| `dev-host` | You want to see the extension run, optionally with a plugins worktree or Agentforce Vibes | A running Extension Development Host with an SFDX project open | Writes build output only | [#180](https://github.com/forcedotcom/salesforce-metadata-visualizer/pull/180) |
| `engine-e2e` | You changed the web adapter, bundle, host contract, extension commands or webview | How to run and extend the web-seam Playwright lane (VS Code lane pending) | Tests only | On main; VS Code lane in [#183](https://github.com/forcedotcom/salesforce-metadata-visualizer/pull/183) |
| `vsix` | You need an installable extension package to try open PRs | A VSIX built from one or more open PRs merged on a fresh main in a throwaway worktree, with the plugin UI step done so it is not stale | Build output only, never pushed | [#172](https://github.com/forcedotcom/salesforce-metadata-visualizer/pull/172) |
| `qe` | A release is about to go out | A checklist built from the diff, an install into a throwaway profile, the E2E lane against the VSIX, and a GO / NO-GO | Never publishes | [#181](https://github.com/forcedotcom/salesforce-metadata-visualizer/pull/181) |
| `release` | You are ready to release a package | Guided release of core-sdk, viz-core, vscode-ext or web, in the right order | Merging the release PR publishes; it merges only after your explicit yes | [#175](https://github.com/forcedotcom/salesforce-metadata-visualizer/pull/175) |
| `deps-sync` | Pins in `package.json` or the lockfile may be stale | A drift report and, on request, the fix as a PR | PR only after your yes | [#176](https://github.com/forcedotcom/salesforce-metadata-visualizer/pull/176) |
| `release-retro` | After a release | Timing, failures, manual toil and drift, with proposed follow-ups | Read-only until you approve the wiki entry or work items | [#182](https://github.com/forcedotcom/salesforce-metadata-visualizer/pull/182) |
| `gus-wi` | A change needs a GUS work item | Search for an existing item, preview, then create and read back | Creates an item only after your yes | [#177](https://github.com/forcedotcom/salesforce-metadata-visualizer/pull/177) |
| `raise-pr` | Your branch is ready | A PR with the title format and `@W-xxxxxxx@` marker CI requires | Commits, pushes and opens a PR, each step confirmed | On main |
| `pr-review` | Someone posted a PR for review | One GitHub review (comment only) and a Slack summary | Local mode prints. PR mode posts on invocation, see Write skills and safety | On main; PR mode in [#178](https://github.com/forcedotcom/salesforce-metadata-visualizer/pull/178) |
| `audit` | You want to check a package for architecture drift | Candidates for code in the wrong layer, host logic leaking into platform-agnostic packages, and doc/code drift | Read-only, never moves code | [#173](https://github.com/forcedotcom/salesforce-metadata-visualizer/pull/173) |

### Use cases and flows

#### Day to day: edit, check, look, test

You changed a core-sdk contract and a plugin consumes it. A plain `tsc` in the plugin passes against the *old* built SDK, which is a false green. `verify` always rebuilds the SDK first, then checks each linked plugin.

```mermaid
flowchart TD
    A[verify] --> B[Find plugin worktrees linked to this repo]
    B --> C[core-sdk typecheck and tests]
    C -->|fail| X[Stop and report the first error]
    C -->|pass| D[Rebuild core-sdk dist]
    D --> E[framework typecheck, tests, build]
    E --> F[Each linked plugin: typecheck and tests]
    F --> G[Matrix report]
```

To look at the change, `dev-host` enforces the order that makes the screen match your code: link the plugins worktree, build the plugin, recompile the extension (which copies plugin UIs into the extension), then launch. Skipping the recompile is why a swapped plugin can show stale UI.

```mermaid
flowchart LR
    A[Link plugins worktree] --> B[Build plugin]
    B --> C[Compile extension]
    C --> D{With Vibes?}
    D -->|yes| E[Check Vibes bundle]
    D -->|no| F[Launch dev host]
    E --> F
    F --> G[Open a metadata file]
```

For automated coverage, `engine-e2e` explains both lanes. The web lane tests the real `WebVisualizationEngine` bundle in a browser iframe. The VS Code lane runs the extension in a real VS Code. Pick by what you changed:

```mermaid
flowchart TD
    A[What changed?] --> B[Web adapter or bundle]
    A --> C[Extension commands, menus, webview]
    A --> D[core-sdk message types]
    B --> W[npm run test:e2e:web]
    C --> V[npm run test:e2e:vscode]
    D --> WV[Run both lanes]
```

#### Opening and reviewing PRs

`gus-wi` and `raise-pr` make the PR pass the title and body checks (`W-` number in the title, `@W-xxxxxxx@` in the body). `pr-review` is run by hand with a PR number or URL. It checks the findings against the PR's real head commit, posts one GitHub review with inline comments (comment only, never approve or request changes), then posts a short summary to Slack. No findings means no GitHub review, only the Slack message. `--dry-run` prints instead of posting.

```mermaid
sequenceDiagram
    participant U as You
    participant C as Claude pr-review
    participant G as GitHub
    participant S as Slack
    U->>C: /pr-review 178
    C->>G: Read PR, diff, checks
    C->>C: Verify each finding at the PR head
    alt findings
        C->>G: Post one review, COMMENT only
    else no findings
        C->>C: Skip the GitHub review
    end
    C->>S: Post summary, threaded when a request exists
    C->>U: Links and what was dropped
```

#### Releasing

Releases are CI driven: a release PR is opened, and merging it publishes. The order is core-sdk, then plugins, then viz-core, then vscode-ext and web. `deps-sync` catches pins that went stale because downstream notification is off. `vsix` builds a VSIX locally from the same commits, `qe` tests that VSIX before you decide (the package CI publishes is built separately from the release tag, so `qe` checks the same code, not the same file), `release` runs the release, and `release-retro` records what the release cost.

```mermaid
flowchart TD
    A[deps-sync: pins current?] --> B[vsix: build a local VSIX]
    B --> C[qe: checklist from the diff]
    C --> D[Install in a throwaway profile]
    D --> E[VS Code E2E against the VSIX]
    E --> F[Manual walkthrough]
    F --> G{GO?}
    G -->|no| H[Fix and rebuild]
    G -->|yes| I[release: merge release PR on your yes]
    I --> J[CI tags and publishes]
    J --> K[release-retro: record learnings]
    H --> B
```

`qe` builds its checklist from the paths that changed since the last `vscode-ext@*` tag, so a docs-only release gets a baseline check and a webview change gets webview checks. A path it cannot map is listed as "uncovered", never skipped silently.

#### What each skill will not do

- Destructive or irreversible steps (publish, tag, merge, push, creating work items, opening bump PRs) are gated on your explicit yes in `release`, `deps-sync`, `gus-wi` and `raise-pr`. Merging a release PR is the publish step. `pr-review` in PR mode is the exception: typing it with a PR number is the go-ahead to post (see below).
- It will not hide a skipped step: skipped checks are listed as skipped, with the reason.
- After linking worktrees, `verify` and `dev-host` will not run `npm install`, because that would replace the links. (`vsix` installs in its own throwaway worktree before linking, and `deps-sync` may run `npm install --package-lock-only` as part of a confirmed bump.)

### Write skills and safety

Every skill states its side-effect class in a "Safety posture" block. `vsix` never publishes and never pushes.

| Class | Skills | Rule |
|---|---|---|
| Local-only | `vsix`, `verify`, `dev-host`, `qe`, `engine-e2e` | Writes build output or throwaway files only. Never pushes, publishes or posts. |
| Read-mostly, gated writes | `audit`, `release-retro` | Reads and reports. `audit` never moves code. `release-retro` writes its wiki entry or work items only after a separate yes. |
| External writes, human-gated | `release`, `deps-sync`, `gus-wi`, `raise-pr` | Preview, then explicit confirmation, then write. `release` never merges or publishes without a yes for that package and version. |
| Posts on invocation | `pr-review` (PR mode) | Giving it a PR number is the go-ahead to post one GitHub review (comment only) and a Slack message. Use `--dry-run` or `--no-slack` to avoid posting; local mode (no number) posts nothing. |

### Adding or changing a skill

The recommended convention is one skill per PR, with a `W-` work item (the PR title check requires the `W-` number; nothing enforces one skill per PR). A skill is `.claude/skills/<name>/SKILL.md` with a `name` and a `description` that lists the phrases that should trigger it. Name skills for the task (`verify`, not `visualizer-verify`). Keep the "will not" list honest and put any destructive step behind an explicit confirmation, and state its side-effect class in the table above. See [CONTRIBUTING.md](./CONTRIBUTING.md) for general PR guidance.

To check the catalog against the directory, list any skill missing from the table (no output means in sync):

```bash
for d in .claude/skills/*/; do n=$(basename "$d"); grep -q "| \`$n\` |" README.md || echo "missing from catalog: $n"; done
```

Some directories are helpers rather than catalog entries (for example `pr-description`, `telemetry-kql`, `update-changelog`, `update-documentation`, `breaking-change-analysis`); expect them in the output until they are added or deliberately excluded.

## 📝 Contributing

See [CONTRIBUTING.md](./CONTRIBUTING.md) for contribution guidelines.

## 📄 License

This project is licensed under the **BSD 3-Clause License**.

See the [LICENSE.txt](./LICENSE.txt) file for full license text.

Copyright (c) 2026, Salesforce, Inc. All rights reserved.
