---
sidebar_position: 7
title: Packaging & Bundling
---

# Packaging & Bundling

The most confusing thing for a newcomer is that the visualizations live in a
**separate repo** ([`salesforce-metadata-plugins`](https://github.com/forcedotcom/salesforce-metadata-plugins))
yet ship inside _this_ repo's artifacts. This page explains exactly how the
plugins repo is consumed — how its code and its React UI builds flow into the VS
Code extension (a `.vsix`) and the web adapter (an npm package).

## The mental model

A plugin contributes **two very different kinds of asset**, and they travel by
**two different paths**:

| Asset kind                  | What it is                                                                | How it reaches the consumer                                                                                       |
| --------------------------- | ------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| **Server-side plugin code** | The parser + visualizer classes returned by `getAllVisualizers()`.        | Through the **JS module graph** — the framework `import`s it; the bundler/`node` resolves it from `node_modules`. |
| **React UI builds**         | The compiled `dist/plugins/{id}/ui/` (HTML + JS + CSS) the webview loads. | **Copied as static files** into each consumer's own `dist/`, served at runtime via `reactBuildsBasePath`.         |

Keep these two apart and the whole pipeline makes sense: the parser code is
_bundled_; the UI is _copied_.

## The dependency & consumption graph

```mermaid
flowchart TB
  subgraph Ext["salesforce-metadata-plugins (external repo)"]
    direction TB
    PSRC["src/plugins/{id}/<br/>parser + visualizer"]
    PUI["ui/ (React)"]
    PSRC -->|"tsc"| PJS["dist/index.js<br/>getAllVisualizers()"]
    PUI -->|"Vite build"| PUIB["dist/plugins/{id}/ui/<br/>(HTML + JS + CSS)"]
  end

  NPM["npm: @salesforce/metadata-plugins@^1.4.0"]
  PJS --> NPM
  PUIB --> NPM

  subgraph Repo["salesforce-metadata-visualizer (this monorepo)"]
    direction TB
    CORE["core-sdk<br/>contracts + design-system CSS"]
    FW["framework<br/>static import: getAllVisualizers()"]
    CORE --> FW
    NPM -.->|"dependency"| FW

    subgraph VSC["visualizer-vscode-ext"]
      WP["webpack"]
    end
    subgraph WEB["visualizer-web-adapter"]
      TSC["tsc + copy-plugin-assets.mjs"]
    end
    FW --> WP
    FW --> TSC
  end

  NPM ==>|"parser code bundled +<br/>ui/ copied"| WP
  NPM ==>|"parser code (node_modules) +<br/>ui/ copied"| TSC
  WP --> VSIX["extension.cjs + dist/plugins/ + dist/design-system/<br/>→ vsce package → .vsix"]
  TSC --> WEBPKG["dist/ (index.js + plugins/ + design-system/)<br/>→ npm publish"]
```

## Build order

Because the framework statically imports the plugins package and both adapters
build on the framework, order matters:

```
core-sdk  →  plugins (external)  →  framework  →  { vscode-ext, web-adapter }
```

The plugins package is built and published **independently** — the CI in this
repo installs it from the npm registry (`@salesforce/metadata-plugins@^1.4.0`);
there's no cross-repo checkout. It's declared in two places:

- **`packages/framework/package.json`** → `dependencies` (so the framework's
  `import { getAllVisualizers } from '@salesforce/metadata-plugins'` resolves).
- **The monorepo root `package.json`** → `devDependencies`. This hoists the
  package into the workspace-root `node_modules`, which is where the two
  adapters' copy steps look for its `dist/plugins/`. Neither adapter lists the
  plugins package in its _own_ `package.json`.

:::note Why the framework has a hard dependency
`PluginManager` uses a **static** import, not a dynamic/optional one. That's a
deliberate design choice (see the [Framework Design doc](https://docs.google.com/document/d/1llfetMZeeLjodnp1pC8Amnov7UJQY1EJy5HuR-brf9Y/edit)):
static import means webpack follows the chain and bundles every plugin's
server-side code at build time, giving predictable extension size and activation
time.
:::

## VS Code extension → `.vsix`

The extension is bundled with **webpack** ([`packages/visualizer-vscode-ext/webpack.config.mjs`](https://github.com/forcedotcom/salesforce-metadata-visualizer/blob/main/packages/visualizer-vscode-ext/webpack.config.mjs)).
`npm run build` (= `webpack`) does three things:

1. **Bundle the extension** — entry `src/extension.ts` → `dist/extension.cjs`
   (`target: node`, `libraryTarget: commonjs2`, with `vscode` marked
   `external`). Because the framework statically imports the plugins package,
   every plugin's **parser/visualizer code is pulled into `extension.cjs`** here.
2. **Copy the React UI builds** — a `CopyWebpackPlugin` pattern locates the
   plugins package via `require.resolve('@salesforce/metadata-plugins/package.json')`,
   reads its `dist/plugins/`, and copies **only the files under each plugin's
   `ui/` directory** into the extension's `dist/plugins/`. A `filter` enforces
   this (`.../ui/...` only); the server-side parser files at the plugin root are
   **deliberately not copied** — they're already in `extension.cjs`. A
   `CleanPluginsPlugin` wipes `dist/plugins/` first so stale builds never linger.
3. **Copy + minify the platform CSS** — resolves
   `@salesforce/metadata-core-sdk/design-system`'s `vscode-design-system.css`,
   minifies it with CleanCSS, and writes it to `dist/design-system/platform.css`.

If the plugins package (or its `dist/plugins/`) is missing, webpack throws a
build error with the exact `npm install` / `npm run build:react-apps` fix — so a
half-set-up workspace fails loudly instead of shipping an empty extension.

**Packaging:** `vsce package --no-dependencies` wraps `dist/` into a `.vsix`.
The [`.vscodeignore`](https://github.com/forcedotcom/salesforce-metadata-visualizer/blob/main/packages/visualizer-vscode-ext/.vscodeignore)
excludes `src/`, tests, scripts, and `node_modules/` — everything runtime lives
in `dist/`. So the shipped `.vsix` contains:

```
extension.vsix
├── dist/
│   ├── extension.cjs              ← webpack bundle (incl. plugin parser code)
│   ├── plugins/{id}/ui/           ← copied React builds (webview loads these)
│   └── design-system/platform.css ← minified platform CSS
├── assets/                        ← extension icons
└── package.json                   ← enabledPlugins injected by generate:settings
```

At runtime the extension sets `reactBuildsBasePath = {extensionRoot}/dist/plugins`,
and the framework loads each plugin's webview from `{reactBuildsBasePath}/{pluginId}/ui`.

:::info `enabledPlugins` is generated at publish time
`vscode:prepublish` runs `generate:settings` before `package`. That script
writes the `enabledPlugins` block (display-name → boolean, honoring each
plugin's `defaultEnabled`) into the extension's `package.json` so the settings
UI stays in sync with the shipped plugin set.
:::

## Web adapter → npm package

The web adapter ([`@salesforce/metadata-visualizer-web`](https://github.com/forcedotcom/salesforce-metadata-visualizer/tree/main/packages/visualizer-web-adapter))
does **not** use webpack. Its `build` script is:

```
npm run clean && tsc && node scripts/copy-plugin-assets.mjs
```

1. **`tsc`** compiles `src/` → `dist/` as ESM (`main: ./dist/index.js`). Its
   published `files` are just `dist/**/*`, `README.md`, `LICENSE.txt`.
2. **`copy-plugin-assets.mjs`** mirrors the webpack CopyPlugin block as a small
   standalone script ([`scripts/copy-plugin-assets.mjs`](https://github.com/forcedotcom/salesforce-metadata-visualizer/blob/main/packages/visualizer-web-adapter/scripts/copy-plugin-assets.mjs)).
   It resolves the plugins package from the hoisted root `node_modules` and:
   - copies each `dist/plugins/{id}/ui/` → the adapter's `dist/plugins/{id}/ui/`,
   - copies core-sdk's `vscode-design-system.css` → `dist/design-system/platform.css`,
   - copies any additional theme sheets (`*-design-system.css`) as-is, and
     **fails the build** if the theme catalog advertises a sheet core-sdk didn't
     compose.

After this step, the adapter's `BundledPluginAssetReader` serves plugin UIs and
CSS **exclusively from its own `dist/`** — so the _asset-serving_ path has no
runtime reach into `node_modules/@salesforce/metadata-plugins`. (The plugins'
parser code still arrives the normal way, as a transitive dependency through the
framework.)

:::tip Coupled files
[`BundledPluginAssetReader.ts`](https://github.com/forcedotcom/salesforce-metadata-visualizer/blob/main/packages/visualizer-web-adapter/src/pluginAssets/BundledPluginAssetReader.ts)
(reads assets from `dist/`) and
[`copy-plugin-assets.mjs`](https://github.com/forcedotcom/salesforce-metadata-visualizer/blob/main/packages/visualizer-web-adapter/scripts/copy-plugin-assets.mjs)
(writes them there) share a directory contract — `dist/plugins/{id}/ui/` and
`dist/design-system/platform.css`. Change one and you almost always change the
other.
:::

## Shared constants

Both adapters build their paths from the same core-sdk constants, so the layout
can never drift between them:

| Constant            | Value       | Meaning                                 |
| ------------------- | ----------- | --------------------------------------- |
| `PLUGINS_DIST_DIR`  | `'dist'`    | The plugin's build output root.         |
| `PLUGINS_DIR`       | `'plugins'` | The per-plugin subfolder under `dist/`. |
| `REACT_UI_DIR_NAME` | `'ui'`      | The React build subfolder per plugin.   |

## Recap

- **Parser/visualizer code** is _bundled_ via the JS import chain
  (`framework → @salesforce/metadata-plugins`): webpack folds it into
  `extension.cjs` for VS Code; `node` resolves it from `node_modules` for the web
  adapter.
- **React UI builds** are _copied_ into each consumer's `dist/plugins/{id}/ui/`
  and served at runtime via `reactBuildsBasePath`.
- The VS Code extension ships a `.vsix` (webpack + `vsce`); the web adapter ships
  an npm package (`tsc` + copy script).
- The external plugins package is installed from npm — declared in the framework
  and at the monorepo root — never checked out cross-repo during a build.
