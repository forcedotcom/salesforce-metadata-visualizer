# Implementation Spec: Web Adapter Light Theme Support

## Intent

Enable non-VS Code hosts (App Studio / Codey Studio) to request light-mode visualizations via `visualizeMetadata(pluginId, { theme: 'light' })`. The adapter will return a self-contained bundle with light-theme CSS inlined, eliminating the dark-fallback issue that currently forces all browser iframe visualizations into dark mode. Omitting the `theme` option preserves today's byte-for-byte dark-fallback behavior, ensuring zero impact on existing VS Code and web consumers.

**Problem solved:** The current design-system CSS (`vscode-design-system.css`) defines every `--mv-*` token as `var(--vscode-*, <dark-fallback>)`. In VS Code webviews, the host injects `--vscode-*` from the active theme. In plain browser iframes (the web adapter path), nothing injects those variables, so every token falls to its dark fallback. App Studio previously worked around this by injecting a light `--vscode-*` overlay through an external `platform.css` seam. When they adopted the productionized `@salesforce/metadata-visualizer-web` adapter (which correctly inlines all assets into a self-contained bundle), that external seam was closed. The fix must now live in the library: author a light theme sheet and let the host request it per-call.

## Files & Packages Touched

All paths are absolute from repo root. Each section groups files by the package they belong to.

### `packages/core-sdk/` (4 new files, 2 modified)

**New files:**

- `packages/core-sdk/src/sdk/design-system/themes.ts` — Theme catalog: `DESIGN_SYSTEM_THEMES` (readonly string array = `['light']`), `DesignSystemTheme` (literal type = `'light'`), `isDesignSystemTheme(val: unknown): val is DesignSystemTheme` (type guard), `designSystemCssFileName(theme?: DesignSystemTheme): string` (returns `'platform.css'` for `undefined`, `'light-design-system.css'` for `'light'`). BSD-3-Clause header. ESM with `.js` import suffixes.

- `packages/core-sdk/src/sdk/design-system/themes/light.css` — Full light theme: declares all 58 `--vscode-*` variables that `vscode-design-system.css` references. Values aligned to VS Code "Light Modern" theme. Seven `charts-*` values are Salesforce-authored (VS Code Light Modern publishes none). All chart colors must meet WCAG 1.4.11 (≥ 3:1 contrast on `#ffffff` canvas), body text must meet WCAG-AA (≥ 4.5:1). Dark is NOT re-authored — dark remains the base sheet's inline fallbacks. BSD-3-Clause header.

- `packages/core-sdk/src/sdk/design-system/themes/` (directory) — Container for authored theme sheets.

**Modified files:**

- `packages/core-sdk/src/sdk/design-system/index.ts` — Add exports:

  ```typescript
  export { DESIGN_SYSTEM_THEMES, isDesignSystemTheme, designSystemCssFileName } from './themes.js';
  export type { DesignSystemTheme } from './themes.js';
  ```

- `packages/core-sdk/scripts/copy-css.cjs` — Extend to compose themes **into `dist/` only** (never write generated CSS back into `src/` — a generated file in the source tree would get committed and drift). After copying existing `*-design-system.css` files (line 16-20), add:
  1. If `themes/` dir exists, read each `themes/<name>.css`.
  2. For each theme, compose `themes/<name>.css` + `vscode-design-system.css` → write directly to `dist/sdk/design-system/<name>-design-system.css`.
  3. Composition order: theme layer FIRST (the `--vscode-*` declarations), then base sheet. Note this is for readability, not correctness — CSS custom properties resolve dynamically per element, so `--mv-*` reads whatever `--vscode-*` is declared regardless of source order; the base sheet declares no `--vscode-*` itself (verified), so there is exactly one declaration site (the theme layer).

### `packages/visualizer-web-adapter/` (3 modified files, 1 new type)

**Modified files:**

- `packages/visualizer-web-adapter/src/WebVisualizationEngine.ts` —
  - Add `VisualizeMetadataOptions` interface at top of file (after imports):
    ```typescript
    export interface VisualizeMetadataOptions {
      theme?: DesignSystemTheme;
    }
    ```
  - Change `visualizeMetadata(pluginId: string)` signature to `visualizeMetadata(pluginId: string, options?: VisualizeMetadataOptions)`.
  - Validate `options.theme` up front (line 92-114, before plugin verification): if `options?.theme` is present and NOT valid per `isDesignSystemTheme()`, return `{ bundle: null, error: { message: 'Invalid theme: <val>', category: ErrorCategory.Validation } }`. No silent fallback.
  - Thread `options?.theme` into `this.assetReader.readDesignSystemCss(options?.theme)` (line 118).
  - Update the bundle's `cacheControl` (line 131): drop `immutable` → `'public, max-age=86400'` (the body now varies by theme + plugin-build without the URL changing; multi-theme callers must vary their own cache key by theme). Add a code comment explaining the reasoning.

- `packages/visualizer-web-adapter/src/pluginAssets/BundledPluginAssetReader.ts` —
  - Change `readDesignSystemCss()` signature to `readDesignSystemCss(theme?: DesignSystemTheme)`.
  - Import `{ designSystemCssFileName, type DesignSystemTheme }` from `@salesforce/metadata-core-sdk/design-system`.
  - Use `designSystemCssFileName(theme)` to resolve the CSS filename (default → `'platform.css'`, `'light'` → `'light-design-system.css'`).
  - Construct `cssPath` as `path.join(this.bundledRoot, 'design-system', fileName)`.
  - On ENOENT, throw a descriptive error: `Platform CSS for theme '<theme>' not found in bundled dist (looked at ${cssPath})`.

- `packages/visualizer-web-adapter/scripts/copy-plugin-assets.mjs` —
  - After copying `vscode-design-system.css` → `platform.css` (line 100), enumerate and copy each authored theme sheet:
    1. Resolve core-sdk's design-system dir (already done at line 93: `const dsDir = path.dirname(dsEntry)`).
    2. Read `dsDir` for files matching `*-design-system.css` (excluding `vscode-design-system.css`).
    3. For each, copy `dsDir/<name>-design-system.css` → `dist/design-system/<name>-design-system.css`.
    4. Log `[metadata-visualizer-web] copied design-system/<name>-design-system.css` for each.

- `packages/visualizer-web-adapter/src/index.ts` — Add exports:
  ```typescript
  export type { VisualizeMetadataOptions } from './WebVisualizationEngine.js';
  export {
    DESIGN_SYSTEM_THEMES,
    isDesignSystemTheme,
  } from '@salesforce/metadata-core-sdk/design-system';
  export type { DesignSystemTheme } from '@salesforce/metadata-core-sdk/design-system';
  ```

## Dependency-Direction Impact

**Respects the one-way flow:** `core-sdk <- visualizer-web-adapter`. The web adapter imports new symbols from `@salesforce/metadata-core-sdk/design-system` (a downward import). No upward or cross-adapter imports introduced. The `visualizer-web-adapter` architecture test (`npm run test:architecture`) must be re-run to confirm no boundary violations.

## Public-Contract Impact

### Core-SDK Contract (Consumed by External Plugins Repo)

The `@salesforce/metadata-core-sdk/design-system` subpath export is **extended** with new symbols:

- `DESIGN_SYSTEM_THEMES: readonly string[]` — Catalog of available theme names.
- `DesignSystemTheme` (type) — Literal union of valid theme names.
- `isDesignSystemTheme(val: unknown): val is DesignSystemTheme` — Type guard.
- `designSystemCssFileName(theme?: DesignSystemTheme): string` — Filename resolver.

**Additive and safe:** These are new exports on an existing subpath. Existing consumers (plugins repo) that don't import these symbols are unaffected. Plugins that want theme-aware behavior can now import the catalog and type guard. The base sheet (`vscode-design-system.css`) and its `--mv-*` token contract remain unchanged — we're only adding a themed variant of the `--vscode-*` layer.

**README update required:** The `packages/core-sdk/README.md` section on "Design System" must document the new theme catalog exports and their usage pattern. Specifically:

````markdown
## Design System

### Theme Catalog

The design system provides a small catalog of authored themes:

- `DESIGN_SYSTEM_THEMES` — Readonly array of available theme names (currently `['light']`).
- `DesignSystemTheme` — Literal type union of valid theme names.
- `isDesignSystemTheme(val: unknown): val is DesignSystemTheme` — Type guard for runtime validation.
- `designSystemCssFileName(theme?: DesignSystemTheme): string` — Resolves theme to CSS filename (`undefined` → `'platform.css'`, `'light'` → `'light-design-system.css'`).

Usage:

```typescript
import {
  DESIGN_SYSTEM_THEMES,
  isDesignSystemTheme,
  designSystemCssFileName,
} from '@salesforce/metadata-core-sdk/design-system';

// Validate user input
if (!isDesignSystemTheme(userTheme)) {
  throw new Error(`Invalid theme: ${userTheme}`);
}

// Resolve to filename
const cssFile = designSystemCssFileName(userTheme);
```
````

````

### Web Adapter Contract

The `@salesforce/metadata-visualizer-web` public API is **extended**:

- `WebVisualizationEngine.visualizeMetadata(pluginId, options?)` — New optional `options` parameter.
- `VisualizeMetadataOptions { theme?: DesignSystemTheme }` — New exported type.
- Re-exported: `DESIGN_SYSTEM_THEMES`, `DesignSystemTheme`, `isDesignSystemTheme` from core-sdk (convenience).

**Additive and backward-compatible:** The `options` parameter is optional. Existing callers (`visualizeMetadata(pluginId)`) continue to work unchanged (byte-for-byte dark-fallback behavior). New callers can opt into light theme via `visualizeMetadata(pluginId, { theme: 'light' })`. An unknown `theme` value returns a `Validation` error, not a silent fallback — consistent with the adapter's error-first boundary contract.

**README update required:** The `packages/visualizer-web-adapter/README.md` section on "Core API" (specifically the `visualizeMetadata` method) must document the new `options` parameter and theme validation behavior.

## Approach

Step-by-step implementation, respecting monorepo invariants and the strict publish-ordering constraint (core-sdk must build + publish before web-adapter can consume the new symbols).

### 1. Author the Light Theme (Core-SDK)

**File:** `packages/core-sdk/src/sdk/design-system/themes/light.css`

Declare all 58 `--vscode-*` variables that the base sheet (`vscode-design-system.css`) references, using the **validated palette in Decision 3a**. The reference PR (git.soma jcarver/metadata-visualizer-w22450712-preview#1) is prior art only — its chart palette was measured and 3 of 7 fail the WCAG floor (Decision 3), so do not copy values from it; derive from Decision 3a, which was contrast-checked against the same formula the test uses.

**Critical constraints:**

- **Parity:** Every `--vscode-*` var that `vscode-design-system.css` reads MUST be declared. Missing vars will fall to dark fallbacks. The `theme-parity.test.ts` (see Test Plan) enforces this programmatically.
- **WCAG floors:**
  - Body text (`--vscode-foreground` on `--vscode-editor-background`): ≥ 4.5:1 (WCAG-AA).
  - Chart colors (`--vscode-charts-{blue,green,red,orange,purple,yellow,lines}` on `#ffffff`): ≥ 3:1 (WCAG 1.4.11 non-text contrast).
  - The test suite validates these numerically.
- **No dark re-authoring:** Dark is NOT a theme file. Dark stays the base sheet's inline fallbacks (`vscode-design-system.css` line 19-267). The `platform.css` output (no theme specified) is byte-identical to today.
- **BSD-3-Clause header:** Required on all new source files.

**Author from the validated palette in Decision 3a** (every value there was contrast-checked). Structure (truncated):

```css
/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

/* Light theme — VS Code "Light Modern" aligned, tuned so every meaningful
   color clears its WCAG floor on a light canvas. See spec Decision 3a. */
:root {
  /* Canvas / shell */
  --vscode-editor-background: #ffffff;
  --vscode-foreground: #3b3b3b;          /* 11.2:1 on white — NOT pure #000 */

  /* ... (all 58 variables — full list in Decision 3a) ... */

  /* Charts — darkened from the SLDS bright hues so they clear 3:1 on white.
     Do NOT use the bright #4bca81/#fe9339/#e4a201 — they fail the parity test. */
  --vscode-charts-blue: #0b66c2;
  --vscode-charts-green: #137a3c;
  --vscode-charts-red: #d13438;
  --vscode-charts-orange: #b5620a;
  --vscode-charts-yellow: #946a00;
  --vscode-charts-purple: #8250df;
  --vscode-charts-lines: #767676;
}
````

### 2. Build the Theme Catalog (Core-SDK)

**File:** `packages/core-sdk/src/sdk/design-system/themes.ts`

Define the catalog, type, type guard, and filename resolver. ESM with `.js` import suffixes. BSD-3-Clause header.

```typescript
/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

/**
 * Available design system themes.
 * Each theme provides a full `--vscode-*` variable layer that the base
 * sheet (`vscode-design-system.css`) reads for its `--mv-*` token definitions.
 */
export const DESIGN_SYSTEM_THEMES = ['light'] as const;

/**
 * Union of valid theme names.
 */
export type DesignSystemTheme = (typeof DESIGN_SYSTEM_THEMES)[number];

/**
 * Type guard: checks if a value is a valid theme name.
 * Use this to validate user input before passing to theme-aware APIs.
 */
export function isDesignSystemTheme(val: unknown): val is DesignSystemTheme {
  return typeof val === 'string' && (DESIGN_SYSTEM_THEMES as readonly string[]).includes(val);
}

/**
 * Resolve a theme to its CSS filename.
 * @param theme - Optional theme name. Undefined resolves to the default (dark-fallback) sheet.
 * @returns CSS filename (`'platform.css'` for undefined, `'<theme>-design-system.css'` otherwise)
 */
export function designSystemCssFileName(theme?: DesignSystemTheme): string {
  return theme ? `${theme}-design-system.css` : 'platform.css';
}
```

**Export from index:** Add to `packages/core-sdk/src/sdk/design-system/index.ts`:

```typescript
export { DESIGN_SYSTEM_THEMES, isDesignSystemTheme, designSystemCssFileName } from './themes.js';
export type { DesignSystemTheme } from './themes.js';
```

### 3. Extend the CSS Build Script (Core-SDK)

**File:** `packages/core-sdk/scripts/copy-css.cjs`

After the existing `vscode-design-system.css` → `dist/` copy (line 16-20), add theme composition that writes **straight to `dist/`** (the `DESIGN_SYSTEM_DIST` the script already defines and `mkdir`s at line 12-14):

```javascript
// Compose themes into dist/ ONLY: themes/<name>.css + vscode-design-system.css → dist/.../<name>-design-system.css.
// We never write the composed sheet back into src/ — it is a generated artifact and would otherwise be committed and drift.
const THEMES_DIR = path.join(DESIGN_SYSTEM_SRC, 'themes');
if (fs.existsSync(THEMES_DIR)) {
  const baseSheet = fs.readFileSync(
    path.join(DESIGN_SYSTEM_SRC, 'vscode-design-system.css'),
    'utf-8'
  );

  fs.readdirSync(THEMES_DIR)
    .filter((file) => file.endsWith('.css'))
    .forEach((file) => {
      const themeName = file.replace('.css', '');
      const themeSheet = fs.readFileSync(path.join(THEMES_DIR, file), 'utf-8');
      // Theme layer first, then base (readability only — cascade order is not
      // correctness here; the base sheet declares no --vscode-* of its own).
      const composed = `${themeSheet}\n\n${baseSheet}`;
      const outName = `${themeName}-design-system.css`;
      fs.writeFileSync(path.join(DESIGN_SYSTEM_DIST, outName), composed, 'utf-8');
      console.log(`[core-sdk] composed theme: ${outName}`);
    });
}
```

Because this writes to `dist/` directly, add a `.gitignore` guard (or rely on the existing `dist/` ignore) so no `*-design-system.css` other than the source `vscode-design-system.css` is ever tracked. The authored input lives at `src/.../themes/light.css`; the composed output lives only at `dist/.../light-design-system.css`.

### 4. Extend the Web Adapter Bundle Generation (Web Adapter)

#### 4a. Update `WebVisualizationEngine.visualizeMetadata`

**File:** `packages/visualizer-web-adapter/src/WebVisualizationEngine.ts`

1. Define the options interface (after imports, before the class):

```typescript
export interface VisualizeMetadataOptions {
  /** Optional theme name. If omitted, returns the default (dark-fallback) bundle. */
  theme?: DesignSystemTheme;
}
```

2. Import from core-sdk:

```typescript
import {
  isDesignSystemTheme,
  type DesignSystemTheme,
} from '@salesforce/metadata-core-sdk/design-system';
```

3. Change method signature (line 88):

```typescript
async visualizeMetadata(
  pluginId: string,
  options?: VisualizeMetadataOptions
): Promise<{ bundle: HttpAsset<string> | null; error: PluginError | null }> {
```

4. Validate `options.theme` early (after `pluginId` validation, before plugin verification, around line 103):

```typescript
// Validate theme if provided
if (options?.theme !== undefined && !isDesignSystemTheme(options.theme)) {
  return {
    bundle: null,
    error: {
      message: `Invalid theme: ${options.theme}`,
      category: ErrorCategory.Validation,
    },
  };
}
```

5. Thread `theme` into asset reader (line 118):

```typescript
const platformCss = await this.assetReader.readDesignSystemCss(options?.theme);
```

6. Update cache-control (line 131):

```typescript
// Bundle is the static plugin UI shell + themed CSS. The shell is keyed by
// (pluginId, theme) and is an immutable build artifact per that key, safe to
// cache for a day. However, the body varies by theme and plugin-build version
// without the URL changing (callers control the theme via options, not URL).
// Therefore we drop `immutable` — the client may need to revalidate if theme
// or plugin build changes. Multi-theme callers should vary their own cache
// key by theme to maximize cache hits.
cacheControl: 'public, max-age=86400',
```

7. Update JSDoc example (line 77-86) to show the `options` parameter:

````typescript
 * @example
 * ```typescript
 * // Default (dark-fallback) bundle
 * const { bundle, error } = await engine.visualizeMetadata('flexipage-visualizer');
 *
 * // Light theme bundle
 * const { bundle, error } = await engine.visualizeMetadata('flexipage-visualizer', { theme: 'light' });
 *
 * if (error) {
 *   console.error('Bundle generation failed:', error.message);
 *   res.status(error.category === 'Validation' ? 400 : error.category === 'Configuration' ? 404 : 500).json({ error: error.message });
 * } else if (bundle) {
 *   res.type(bundle.contentType).send(bundle.body);
 * }
 * ```
````

#### 4b. Update `BundledPluginAssetReader`

**File:** `packages/visualizer-web-adapter/src/pluginAssets/BundledPluginAssetReader.ts`

1. Import from core-sdk (after existing imports):

```typescript
import {
  designSystemCssFileName,
  type DesignSystemTheme,
} from '@salesforce/metadata-core-sdk/design-system';
```

2. Change `readDesignSystemCss` signature (line 70):

```typescript
async readDesignSystemCss(theme?: DesignSystemTheme): Promise<string> {
```

3. Resolve filename via helper (line 71):

```typescript
const fileName = designSystemCssFileName(theme);
const cssPath = path.join(this.bundledRoot, 'design-system', fileName);
```

4. Update error message (line 75-77) to mention the theme:

```typescript
throw mapEnoent(
  err,
  () =>
    new Error(
      `Platform CSS for theme '${theme ?? 'default'}' not found in bundled dist (looked at ${cssPath})`
    )
);
```

#### 4c. Extend the Asset Copy Script

**File:** `packages/visualizer-web-adapter/scripts/copy-plugin-assets.mjs`

After copying `vscode-design-system.css` → `platform.css` (line 100), add theme sheet enumeration + copy:

```javascript
// Copy each authored theme sheet (e.g., light-design-system.css) to dist/design-system/.
const allDsFiles = await fs.readdir(dsDir);
const themeSheets = allDsFiles.filter(
  (f) => f.endsWith('-design-system.css') && f !== 'vscode-design-system.css'
);
for (const sheet of themeSheets) {
  await fs.copyFile(path.join(dsDir, sheet), path.join(cssDistDir, sheet));
  console.log(`[metadata-visualizer-web] copied design-system/${sheet}`);
}
```

#### 4d. Export New API Surface

**File:** `packages/visualizer-web-adapter/src/index.ts`

Add exports (after existing exports):

```typescript
// Options and theme catalog
export type { VisualizeMetadataOptions } from './WebVisualizationEngine.js';
export {
  DESIGN_SYSTEM_THEMES,
  isDesignSystemTheme,
} from '@salesforce/metadata-core-sdk/design-system';
export type { DesignSystemTheme } from '@salesforce/metadata-core-sdk/design-system';
```

### 5. Build and Test Order

**Critical:** The web adapter's `scripts/copy-plugin-assets.mjs` reads the built `dist/sdk/design-system/*-design-system.css` files from core-sdk's dist. Therefore **core-sdk must build first**.

**Local dev workflow:**

```bash
# 1. Build core-sdk (composes themes + copies to dist)
cd packages/core-sdk
npm run build

# 2. Build web adapter (copies composed sheets from core-sdk dist)
cd ../visualizer-web-adapter
npm run build

# 3. Run tests (both packages)
npm run test
npm run test:architecture
```

**CI workflow:** The root `npm run build` already respects dependency order (`core-sdk` → `framework` → adapters). No CI changes needed.

**Publish-time ordering:** At runtime, the web adapter imports `{ isDesignSystemTheme, designSystemCssFileName, type DesignSystemTheme }` from `@salesforce/metadata-core-sdk/design-system`. These symbols only exist in core-sdk ≥ the version that ships this change. Therefore:

1. Core-sdk must be released + published to npm first.
2. Then web-adapter's `package.json` dependency range `^1.4.0` will resolve to the new core-sdk version at install time (no floor bump needed — `^1.4.0` already includes the new minor/patch).
3. However, if core-sdk receives a MAJOR bump (e.g., 1.4.0 → 2.0.0), web-adapter's floor MUST rise to `^2.0.0`.

**Recommendation for this PR:** Do NOT bump versions in the feature PR. Let the release pipeline (`scripts/prepare-release.js`) handle versioning + tagging. The feature PR delivers the code; the release workflow delivers the versioned npm packages. This keeps the PR focused and avoids manual coordination with the release script.

## Test Plan

No coverage threshold in this repo — name the tests that make the change provably correct.

### Core-SDK Tests

**File:** `packages/core-sdk/src/sdk/design-system/__tests__/theme-parity.test.ts` (NEW)

Tests the theme catalog + light theme for parity and WCAG compliance:

1. **Catalog exhaustiveness:** `DESIGN_SYSTEM_THEMES` contains exactly `['light']`.
2. **Type guard correctness:** `isDesignSystemTheme('light')` → `true`, `isDesignSystemTheme('dark')` → `false`, `isDesignSystemTheme(null)` → `false`.
3. **Filename resolver:** `designSystemCssFileName()` → `'platform.css'`, `designSystemCssFileName('light')` → `'light-design-system.css'`.
4. **Variable parity:** Parse `vscode-design-system.css` for all `--vscode-*` references (should be **exactly 58** distinct vars — verified against the current tree). Parse the **authored `themes/light.css`** for all `--vscode-*` declarations. Assert: every referenced var is declared by the light sheet, AND no stray declarations (declared-but-never-referenced). Reading the _authored source_ (not the composed `dist/` output) means the test needs no prior build step and is hermetic.
5. **WCAG value checks** (read from `themes/light.css`):
   - Parse `--vscode-editor-background` (should be `#ffffff` / high-luminance) and `--vscode-foreground` (dark). Calculate contrast ratio. Assert ≥ 4.5:1.
   - Parse the seven `--vscode-charts-*` vars. For each, calculate contrast ratio against `#ffffff`. Assert ≥ 3:1 (WCAG 1.4.11 non-text).
   - **Use the small inline luminance function — do NOT add a dependency.** `tinycolor2` is NOT installed in this workspace, and adding it would trip the `block-npm-install` guard (dependency changes are human-gated). The inline `calculateContrast` below is sufficient and has zero deps.
   - **Only assert on the color-bearing vars.** The parity test still checks all 58 are _declared_, but the WCAG value checks apply only to the meaningful color pairs enumerated in Decision 3a (text ≥ 4.5:1, graphical ≥ 3:1). Do NOT assert a floor on `--vscode-disabledForeground` (disabled text is WCAG-exempt and is intentionally ~2.6:1), on the structural border vars, or on the font vars.

**Example test structure:**

```typescript
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { DESIGN_SYSTEM_THEMES, isDesignSystemTheme, designSystemCssFileName } from '../themes.js';

describe('Theme Parity and WCAG', () => {
  test('catalog contains exactly [light]', () => {
    expect([...DESIGN_SYSTEM_THEMES]).toEqual(['light']);
  });

  test('type guard rejects invalid themes', () => {
    expect(isDesignSystemTheme('light')).toBe(true);
    expect(isDesignSystemTheme('dark')).toBe(false);
    expect(isDesignSystemTheme(null)).toBe(false);
    expect(isDesignSystemTheme(undefined)).toBe(false);
  });

  test('filename resolver', () => {
    expect(designSystemCssFileName()).toBe('platform.css');
    expect(designSystemCssFileName('light')).toBe('light-design-system.css');
  });

  test('light theme declares all 58 --vscode-* vars referenced by base sheet (and no strays)', () => {
    const baseCss = readFileSync(resolve(__dirname, '../vscode-design-system.css'), 'utf-8');
    // Read the AUTHORED theme, not the composed dist output — hermetic, no build needed.
    const lightCss = readFileSync(resolve(__dirname, '../themes/light.css'), 'utf-8');

    // References in the base sheet look like `var(--vscode-foo, fallback)`.
    const referencedVars = new Set(
      [...baseCss.matchAll(/var\(\s*(--vscode-[a-zA-Z0-9-]+)/g)].map((m) => m[1])
    );
    expect(referencedVars.size).toBe(58);

    // Declarations in the theme look like `--vscode-foo: value;` (must be at a property position).
    const declaredVars = new Set(
      [...lightCss.matchAll(/(^|[\s;{])(--vscode-[a-zA-Z0-9-]+)\s*:/g)].map((m) => m[2])
    );

    // Every referenced var must be declared…
    expect([...referencedVars].filter((v) => !declaredVars.has(v))).toEqual([]);
    // …and no theme var is declared that the base sheet never reads (catches typos/drift).
    expect([...declaredVars].filter((v) => !referencedVars.has(v))).toEqual([]);
  });

  test('light theme body text meets WCAG-AA (≥ 4.5:1)', () => {
    const lightCss = readFileSync(resolve(__dirname, '../themes/light.css'), 'utf-8');
    const bg = extractColorValue(lightCss, '--vscode-editor-background');
    const fg = extractColorValue(lightCss, '--vscode-foreground');
    const contrast = calculateContrast(bg, fg);
    expect(contrast).toBeGreaterThanOrEqual(4.5);
  });

  test('light theme chart colors meet WCAG 1.4.11 (≥ 3:1 on white)', () => {
    const lightCss = readFileSync(resolve(__dirname, '../themes/light.css'), 'utf-8');
    const chartVars = [
      '--vscode-charts-blue',
      '--vscode-charts-green',
      '--vscode-charts-red',
      '--vscode-charts-orange',
      '--vscode-charts-purple',
      '--vscode-charts-yellow',
      '--vscode-charts-lines',
    ];

    chartVars.forEach((varName) => {
      const color = extractColorValue(lightCss, varName);
      const contrast = calculateContrast('#ffffff', color);
      expect(contrast).toBeGreaterThanOrEqual(3.0);
    });
  });
});

// Helper: extract the value of a CSS variable (last declaration wins, matching the cascade).
function extractColorValue(css: string, varName: string): string {
  const matches = [...css.matchAll(new RegExp(`${varName}\\s*:\\s*([^;]+);`, 'g'))];
  if (matches.length === 0) throw new Error(`Variable ${varName} not found in CSS`);
  return matches[matches.length - 1][1].trim();
}

// Parse #rgb, #rrggbb, or rgb()/rgba() into [r,g,b] 0-255. No dependency (tinycolor2 is not installed).
function parseRgb(color: string): [number, number, number] {
  const c = color.trim();
  if (c.startsWith('#')) {
    const h = c.slice(1);
    const full =
      h.length === 3
        ? h
            .split('')
            .map((x) => x + x)
            .join('')
        : h;
    return [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16)) as [number, number, number];
  }
  const m = c.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
  if (!m) throw new Error(`Unsupported color format: ${color}`);
  return [Number(m[1]), Number(m[2]), Number(m[3])];
}

// WCAG 2.x contrast ratio. For values with alpha we compare the solid color;
// the asserted pairs (bg, fg, charts) are all opaque, so alpha never affects a floor.
function calculateContrast(color1: string, color2: string): number {
  const lum = (color: string) => {
    const rgb = parseRgb(color).map((v) => {
      const s = v / 255;
      return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
  };
  const l1 = lum(color1);
  const l2 = lum(color2);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}
```

### Web Adapter Tests

**File:** `packages/visualizer-web-adapter/src/pluginAssets/__tests__/BundledPluginAssetReader.test.ts` (EXTEND)

Add test cases for the themed `readDesignSystemCss`:

1. **Default (no theme):** `readDesignSystemCss()` → reads `platform.css` (dark-fallback sheet).
2. **Light theme:** `readDesignSystemCss('light')` → reads `light-design-system.css` (composed light sheet).
3. **Missing theme file:** `readDesignSystemCss('light')` when `light-design-system.css` is absent → descriptive throw mentioning the theme.

**File:** `packages/visualizer-web-adapter/src/__tests__/WebVisualizationEngine.test.ts` (EXTEND)

Add test cases for the themed `visualizeMetadata`:

1. **No theme (backward compat):** `visualizeMetadata(pluginId)` → reader called with `undefined`, bundle contains `platform.css` inlined.
2. **Valid theme:** `visualizeMetadata(pluginId, { theme: 'light' })` → reader called with `'light'`, bundle contains `light-design-system.css` inlined.
3. **Invalid theme:** `visualizeMetadata(pluginId, { theme: 'foo' })` → returns `{ bundle: null, error: { category: 'Validation', message: 'Invalid theme: foo' } }`, reader NOT called (short-circuit validation).
4. **Cache-control change:** Assert that the returned `bundle.cacheControl` is `'public, max-age=86400'` (no `immutable`).

**File:** `packages/visualizer-web-adapter/architecture.test.ts` (RE-RUN)

Re-run the architecture test to confirm no dependency-direction violations:

```bash
cd packages/visualizer-web-adapter
npm run test:architecture
```

## Open Questions / Assumptions

### 1. Versioning / Release Process (RESOLVED)

**Decision:** Do NOT bump versions in the feature PR. Let the release pipeline handle versioning.

**Reasoning:** This repo uses a dedicated release pipeline (`scripts/prepare-release.js`, release branches, per-package tags — see `CLAUDE.md` "Release Pipeline"). The feature PR delivers the code; the release workflow delivers the versioned npm packages. Including version bumps in the feature PR couples the code change to the release decision and creates merge conflicts across concurrent PRs. The release script already knows how to bump versions, update downstream deps, generate changelogs, and tag releases — use it.

**Publish-ordering constraint:** At runtime, the web adapter imports symbols from `@salesforce/metadata-core-sdk/design-system` that only exist in the new core-sdk version. Therefore:

1. Core-sdk must be released + published to npm FIRST.
2. Then web-adapter can be released (its `^1.4.0` dep range will resolve to the new core-sdk version at install time).
3. If core-sdk receives a MAJOR bump (1.x → 2.x), web-adapter's floor MUST rise to `^2.0.0` (the release script handles this via its `CORE_SDK_DEPENDENTS` logic).

The feature PR documents this constraint in its CHANGELOG entries but leaves actual version bumps to the release pipeline.

### 2. Cache-Control Change (RESOLVED)

**Decision:** Drop `immutable` from the bundle cache-control in this PR.

**Reasoning:** The bundle body now varies by `(pluginId, theme)` without the URL changing (callers control the theme via the `options` parameter, not a URL path segment). With `immutable`, a client that fetches the default bundle and then requests the light bundle for the same plugin will be served a stale cached copy (the client thinks the URL is immutable and skips revalidation). Dropping `immutable` → `'public, max-age=86400'` allows the client to revalidate after 24 hours or on a hard refresh, which is correct behavior for a body that varies by non-URL parameters.

**Alternative considered:** Vary the URL by theme (e.g., `/bundle/:pluginId/:theme`). Rejected because it requires host-side routing changes in every consumer (App Studio, future hosts). The `options` parameter approach keeps the routing surface stable.

**Comment added to the code:** The cache-control line in `WebVisualizationEngine.visualizeMetadata` will include a comment explaining the reasoning and noting that multi-theme callers should vary their own cache key by theme.

### 3. Charts Palette Provenance (RESOLVED — corrected against the WCAG test)

**Decision:** Ship a Salesforce-authored palette **derived to pass the ≥ 3:1-on-white test**, NOT the reference PR's values. The reference PR's chart colors were verified numerically and **three of the seven fail the very test this spec proposes** — copying them would ship a red build.

**What the reference PR proposed vs. its measured contrast on `#ffffff`:**

| Var             | Reference PR value | Ratio on white | Verdict         |
| --------------- | ------------------ | -------------- | --------------- |
| `charts-blue`   | `#0176d3`          | 4.63:1         | ok              |
| `charts-green`  | `#4bca81`          | **2.09:1**     | **FAILS < 3:1** |
| `charts-red`    | `#c23934`          | 5.35:1         | ok              |
| `charts-orange` | `#fe9339`          | **2.22:1**     | **FAILS < 3:1** |
| `charts-purple` | `#9050e9`          | 4.66:1         | ok              |
| `charts-yellow` | `#e4a201`          | **2.22:1**     | **FAILS < 3:1** |
| `charts-lines`  | `#706e6b`          | 5.08:1         | ok              |

The three bright hues (green/orange/yellow) are legible on a dark canvas but wash out on white — exactly why WCAG 1.4.11 exists. These chart colors feed `--mv-accent-*`, `--mv-status-*`, and `--mv-edge-neutral`, which color nodes, status dots, and ERD edges — **meaningful non-text graphics**, so the 3:1 floor genuinely applies.

**Values to ship (each independently verified ≥ 3:1 on white — see the table in Decision 3a):**

```css
--vscode-charts-blue: #0b66c2; /* 5.69:1 */
--vscode-charts-green: #137a3c; /* 5.42:1 — darkened from the bright #4bca81 */
--vscode-charts-red: #d13438; /* 4.93:1 */
--vscode-charts-orange: #b5620a; /* 4.45:1 — darkened from the bright #fe9339 */
--vscode-charts-yellow: #946a00; /* 4.86:1 — a dark amber; a bright yellow cannot clear 3:1 on white */
--vscode-charts-purple: #8250df; /* 5.05:1 */
--vscode-charts-lines: #767676; /* 4.54:1 — edges are meaningful; VS Code's faint ruler line fails */
```

The palette keeps the same hue families as SLDS (blue/green/red/orange/yellow/purple) so the visualization still "reads" as Salesforce, but each is dropped in lightness until it clears the floor with margin. These can later be re-derived from a formal SLDS-on-light mapping if the design team publishes one; the constraint that must never regress is the numeric floor, which `theme-parity.test.ts` enforces.

### 3a. Full validated palette (reference for the executor)

Every color pairing below was validated with the WCAG 2.x relative-luminance formula (the same math the test uses). Text pairs target AA ≥ 4.5:1; graphical/non-text pairs target ≥ 3:1. The executor should author `light.css` from these values; if any value is changed, re-run the contrast check before committing.

- **Shell/text (on `#ffffff` unless noted):** `--vscode-editor-background: #ffffff`; `--vscode-foreground: #3b3b3b` (11.2:1); `--vscode-descriptionForeground: #5f6368` (6.05:1); `--vscode-disabledForeground: #a1a1a1` (2.58:1 — intentionally low, disabled text is WCAG-exempt and NOT asserted by the test).
- **Node/surface backgrounds (light, near-white so `foreground` stays ≥ 4.5:1 on them):** `--vscode-editorWidget-background: #f8f8f8`; `--vscode-sideBar-background: #f8f8f8`; `--vscode-panel-background: #ffffff`; `--vscode-dropdown-background: #ffffff`; `--vscode-input-background: #ffffff`; `--vscode-minimap-background: #f8f8f8`; `--vscode-widget-background: rgba(255,255,255,0.9)`.
- **Interactive/chrome (text pairs ≥ 4.5:1):** `--vscode-textLink-foreground` / `--vscode-textLink-activeForeground: #005fb8` (6.31:1); `--vscode-button-background: #005fb8` with `--vscode-button-foreground: #ffffff` (6.31:1); `--vscode-button-secondaryBackground: #e5e5e5` with `--vscode-button-secondaryForeground: #3b3b3b` (8.89:1); `--vscode-badge-background: #005fb8` with `--vscode-badge-foreground: #ffffff`; `--vscode-list-activeSelectionBackground: #0060c0` with `--vscode-list-activeSelectionForeground: #ffffff` (6.11:1); `--vscode-textPreformat-foreground: #0a5c79` (7.45:1); `--vscode-focusBorder: #005fb8`.
- **Borders/separators (structural, not contrast-critical but visible on white):** `--vscode-editorGroup-border` / `--vscode-widget-border` / `--vscode-panel-border` / `--vscode-input-border` / `--vscode-dropdown-border: #d4d4d4`; `--vscode-editorRuler-foreground: #d4d4d4`; `--vscode-contrastBorder: transparent` (HC-only, keep transparent).
- **Charts/accents/edges (≥ 3:1 on white):** the seven `charts-*` above.
- **Status/ANSI (graphical ≥ 3:1, error text ≥ 4.5:1):** `--vscode-terminal-ansiGreen: #137a3c` (5.42:1); `--vscode-terminal-ansiCyan: #0a7c8c` (4.91:1); `--vscode-terminal-ansiYellow: #946a00` (4.86:1); `--vscode-errorForeground: #c4291c` (5.70:1); `--vscode-inputValidation-errorBackground: #fdedeb`; `--vscode-inputValidation-errorBorder: #c4291c`.
- **Syntax primitives (rendered as text inside nodes on `#f8f8f8`, ≥ 4.5:1; class icon ≥ 3:1):** `--vscode-debugTokenExpression-string: #a31515` (7.39:1); `--vscode-debugTokenExpression-number: #0a7d33` (4.95:1); `--vscode-debugTokenExpression-boolean: #0000ff` (8.09:1); `--vscode-debugTokenExpression-name: #001080` (14.27:1); `--vscode-symbolIcon-propertyForeground: #3b3b3b`; `--vscode-symbolIcon-classForeground: #9a6700` (4.58:1).
- **Selection/hover tints:** `--vscode-editor-selectionBackground: rgba(0,95,184,0.15)`; `--vscode-list-hoverBackground: #f0f0f0`; `--vscode-scrollbarSlider-background: rgba(100,100,100,0.4)`; `--vscode-scrollbarSlider-hoverBackground: rgba(100,100,100,0.7)`; `--vscode-widget-shadow: rgba(0,0,0,0.16)`.
- **Fonts (carry over the base sheet's own fallbacks; VS Code font vars are environmental, not color):** `--vscode-font-family`, `--vscode-editor-font-family`, `--vscode-editor-font-size: 13px`, `--vscode-editor-font-weight: 400`. Declaring them keeps the parity test green (all 58 declared) and keeps the light bundle self-contained.

### 4. Known Residual Gap (DOCUMENTED, OUT OF SCOPE)

**Gap:** A few hardcoded hexes in the plugin bundle (React Flow chrome — canvas dots, minimap, attribution) live in the **external plugins repo** and cannot be reached by this theme system. These will remain dark-mode colors even in light-themed visualizations.

**Why it's out of scope:** Those hardcodes live in plugin source (`@salesforce/metadata-plugins`), not in this monorepo. Fixing them requires a separate plugins-repo PR to replace hex literals with theme-aware CSS variables or React Flow theme config. App Studio has accepted this gap for the critical demo ETA (end of week). Closing it is a follow-up task.

**Where to document:** CHANGELOG entries in both core-sdk and web-adapter should note this known limitation. Example:

```markdown
### Known Limitations

- React Flow chrome elements (canvas dots, minimap, attribution) in plugin UIs remain dark-mode styled. These elements are rendered by the external `@salesforce/metadata-plugins` package and are not reached by the design-system theme layer. Closing this gap requires a separate plugins-repo change.
```

## Summary

This change extends the core-sdk's design-system contract with a light theme and a small catalog, then threads theme selection through the web adapter's bundle-generation path. The VS Code path is unaffected (VS Code injects `--vscode-*` itself). Existing web-adapter callers are unaffected (omitting `theme` is byte-for-byte the current dark-fallback behavior). New callers can request light via `{ theme: 'light' }`. An unknown theme returns a `Validation` error, not a silent fallback — consistent with the adapter's error-first boundary.

**Dependency direction:** Respected (`core-sdk <- web-adapter`).  
**Public contract:** Additive (new exports, optional parameter, re-exported convenience symbols).  
**Build order:** core-sdk must build first (composes themes); web-adapter's copy script reads from core-sdk dist.  
**Publish order:** core-sdk must publish first; web-adapter's `^1.4.0` dep resolves at install time.  
**Tests:** Parity + WCAG enforcement in core-sdk; theme validation + cache-control in web-adapter; architecture test re-run.  
**Versioning:** Leave to the release pipeline (no version bumps in the feature PR).
