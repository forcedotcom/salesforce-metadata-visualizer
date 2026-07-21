# Feature intake brief

## Work item

**W-23445121** (tracking WI for this work). Note: `W-22450712` appears only in the emu-side reference repo name
(`metadata-visualizer-w22450712-preview`) and is Jay Carver's consumer-side item — not ours.

Source: Slack thread in #codey-studio-metadata-viz (Jay Carver → Kushagra/Mayank, 2026-07-13). App Studio /
Codey Studio needs light-mode visualizations for critical upcoming demos; committed ETA is end of week.

## Outcome (what should be true when this is done)

A non-VS-Code host (the App Studio / Codey Studio web service) can call
`visualizeMetadata(pluginId, { theme: 'light' })` on the web adapter and get a self-contained bundle that renders
the visualization (today: the schema/ERD) in **light mode** in a plain browser iframe — without reaching into any
host-served CSS seam. Omitting `theme` is byte-for-byte the current (dark-fallback) behavior, so existing VS Code and
web consumers are unaffected.

## Type of change (pick one — it routes the work)

- [x] **core-sdk contract change** — adds a small theme catalog to the `@salesforce/metadata-core-sdk/design-system`
      subpath (`DESIGN_SYSTEM_THEMES`, `DesignSystemTheme`, `isDesignSystemTheme()`, `designSystemCssFileName()`).
      Additive, consumed by the web adapter (and available to the external plugins repo).
- [x] **visualizer-web-adapter change** — adds a per-call `theme` option to `visualizeMetadata`, threads it through
      `BundledPluginAssetReader.readDesignSystemCss(theme)`, and copies the built theme sheets in
      `scripts/copy-plugin-assets.mjs`.

> Not a "new metadata type" — plugins are external. This is framework/SDK/adapter support for a styling capability.

## Root cause (why the gap exists — from the thread)

Every `--mv-*` token is defined as `var(--vscode-*, <dark-fallback>)`. In a VS Code webview the host injects
`--vscode-*` from the active theme; in a plain browser iframe nothing does, so every token falls to its **dark
fallback**. App Studio previously injected a light `--vscode-*` overlay through the `@dist/design-system/platform.css`
host seam. When they adopted the productionized `@salesforce/metadata-visualizer-web` adapter, the adapter (correctly)
**inlines all assets** into a self-contained bundle and dropped the external `platform.css` route — closing that
seam. So the fix must now live in the library: author a light theme and let the host request it.

## Surface involved (be specific)

- `packages/core-sdk/src/sdk/design-system/themes.ts` (new) — the catalog + type guard + filename helper.
- `packages/core-sdk/src/sdk/design-system/themes/light.css` (new) — the authored `--vscode-*` variable layer
  (aligned to VS Code "Light Modern"), one value for **each of the 58** `--vscode-*` vars the base sheet reads.
- `packages/core-sdk/src/sdk/design-system/index.ts` — export the new catalog symbols.
- `packages/core-sdk/scripts/copy-css.cjs` — compose `themes/<name>.css` + base sheet → `<name>-design-system.css`.
- `packages/visualizer-web-adapter/src/WebVisualizationEngine.ts` — new `VisualizeMetadataOptions { theme? }`;
  validate theme up front (unknown → `Validation` error, no silent fallback); thread into asset read.
- `packages/visualizer-web-adapter/src/pluginAssets/BundledPluginAssetReader.ts` — `readDesignSystemCss(theme?)`.
- `packages/visualizer-web-adapter/scripts/copy-plugin-assets.mjs` — copy each authored theme sheet into
  `dist/design-system/`.
- `packages/visualizer-web-adapter/src/index.ts` — re-export `DesignSystemTheme`, export `VisualizeMetadataOptions`.

Prior art (reference PR, migrated by Jay Carver): git.soma `jcarver/metadata-visualizer-w22450712-preview` PR #1.
Use as a strong reference, but re-derive against our current tree — do NOT copy blindly (see open questions on
versioning + the `immutable` cache-control change).

## Constraints & invariants in play

- **Dependency direction** `core-sdk <- framework <- {vscode-ext, web-adapter}` — the web adapter consuming a new
  core-sdk export is legal (downward). No upward/cross-adapter imports. Re-run the web-adapter `architecture.test`.
- **Platform-agnostic**: the theme is pure CSS + a tiny catalog; no `vscode`/`fs` in core-sdk. (Node `fs` in the
  build `scripts/*.cjs`/`*.mjs` is fine — those are build tooling, not shipped source.)
- **Design-system contract stays token-based**: we set the `--vscode-*` layer, never plugin `--mv-*` components.
  Dark is NOT re-authored — it remains the base sheet's inline fallbacks (so `platform.css` stays byte-identical).
- **No silent fallback**: an unrecognized `theme` returns a `PluginError` (`ErrorCategory.Validation`), not the
  default sheet — consistent with the adapter's error-first boundary (`{ bundle, error }`).
- **ESM / headers**: core-sdk + web-adapter are ESM (`.js` import suffixes); every new `.ts` file needs the
  BSD-3-Clause header. `copy-css.cjs` is intentionally `.cjs`.
- **Known residual gap (document, don't try to fix here)**: a few hardcoded hexes in the plugin bundle (React Flow
  chrome — canvas dots, minimap, attribution) live in the external **plugins** repo and the theme can't reach them;
  closing those is a separate plugins-repo change. Call this out so expectations are set.

## How we'll know it works (acceptance + tests)

Acceptance: `visualizeMetadata('schema', { theme: 'light' })` returns a bundle whose inlined platform CSS sets
`--vscode-editor-background: #ffffff` (light); `visualizeMetadata('schema')` is unchanged (dark fallbacks); an
unknown theme returns a `Validation` error and never touches the asset reader.

Tests (no coverage threshold — name the ones that make it provably correct):

- **core-sdk `theme-parity.test.ts`** (new): every `--vscode-*` the base sheet references (58) is declared by
  `light.css`; no stray vars; catalog === `['light']`; and **value sanity** — light bg luminance high, fg low,
  body text ≥ 4.5:1 (WCAG-AA), and all seven `charts-*` ≥ 3:1 (WCAG 1.4.11 non-text) on the white canvas.
- **web-adapter `BundledPluginAssetReader.test.ts`**: default → `platform.css`; `theme:'light'` → the variant sheet;
  a theme with no shipped file → descriptive throw.
- **web-adapter `WebVisualizationEngine.test.ts`**: no theme → reader called with `undefined`; `theme:'light'` →
  reader called with `'light'` and the light CSS is inlined; unknown theme → `Validation` error, reader NOT called.
- Re-run `npx jest --selectProjects visualizer-web-adapter architecture`.

## Out of scope / non-goals

- High-contrast theme (deferred).
- Re-authoring a `dark` variant (dark stays the base-sheet fallbacks; `platform.css` unchanged).
- The React-Flow-chrome hardcoded hexes in the external plugins repo (separate change).
- Wiring the theme through the VS Code extension path (VS Code injects `--vscode-*` itself — no change needed there).
- The App Studio consumer-side PRs (their repos).

## Open questions (for the planner to resolve/flag)

1. **Versioning / release process.** The reference PR bumps `core-sdk` 1.4.0→1.5.0 and raises the web-adapter dep
   floor to `^1.5.0`. This repo uses a dedicated release pipeline (`scripts/prepare-release.js`, release branches,
   per-package tags). **Recommendation:** implement the feature WITHOUT version bumps in this PR; let the release
   pipeline bump. But document the release ordering: core-sdk must publish first, then web-adapter's floor rises to
   that version (the new `themes.ts` exports don't exist in published core-sdk 1.4.0). Confirm which the team wants.
2. **`Cache-Control` change.** The reference PR drops `immutable` from the bundle's cache-control (because the body
   now varies by theme/plugin-build without the URL changing) → `public, max-age=86400`. This is a correct and
   arguably necessary change once one path can serve different theme bodies. Include it, with the reasoning in the
   code comment + CHANGELOG, and flag that multi-theme callers must vary their own cache key by theme.
3. **Charts palette provenance.** The seven `charts-*` values are Salesforce-authored (VS Code Light Modern publishes
   none). Ship the reference values (all clear WCAG floors), noting they could later be re-derived from SLDS.
