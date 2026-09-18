/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

const fs = require('fs');
const path = require('path');

// Design-system platform CSS.
const DESIGN_SYSTEM_SRC = path.join('src', 'sdk', 'design-system');
const DESIGN_SYSTEM_DIST = path.join('dist', 'sdk', 'design-system');

fs.mkdirSync(DESIGN_SYSTEM_DIST, { recursive: true });

fs.readdirSync(DESIGN_SYSTEM_SRC)
  .filter(file => file.endsWith('-design-system.css'))
  .forEach(file => {
    fs.copyFileSync(path.join(DESIGN_SYSTEM_SRC, file), path.join(DESIGN_SYSTEM_DIST, file));
  });

// Compose authored themes into dist/ ONLY: themes/<name>.css + vscode-design-system.css
// -> dist/.../<name>-design-system.css. We never write the composed sheet back into
// src/ — it is a generated artifact and would otherwise be committed and drift out of
// sync with the authored theme layer.
const THEMES_DIR = path.join(DESIGN_SYSTEM_SRC, 'themes');
if (fs.existsSync(THEMES_DIR)) {
  const baseSheet = fs.readFileSync(
    path.join(DESIGN_SYSTEM_SRC, 'vscode-design-system.css'),
    'utf-8'
  );

  fs.readdirSync(THEMES_DIR)
    .filter(file => file.endsWith('.css'))
    .forEach(file => {
      const themeName = file.replace('.css', '');
      const themeSheet = fs.readFileSync(path.join(THEMES_DIR, file), 'utf-8');
      // Theme layer first, then base sheet. Order is for readability only — CSS
      // custom properties resolve dynamically per element, and the base sheet
      // declares no --vscode-* of its own, so the theme layer is the single
      // declaration site regardless of concatenation order.
      const composed = `${themeSheet}\n\n${baseSheet}`;
      const outName = `${themeName}-design-system.css`;
      fs.writeFileSync(path.join(DESIGN_SYSTEM_DIST, outName), composed, 'utf-8');
      console.log(`[core-sdk] composed theme: ${outName}`);
    });
}

// Shared component CSS (LegendPanel, ZoomBar, …).
const COMPONENTS_SRC = path.join('src', 'sdk', 'components');
const COMPONENTS_DIST = path.join('dist', 'sdk', 'components');

if (fs.existsSync(COMPONENTS_SRC)) {
  // Recursively copy all .css files preserving structure under components/.
  const walk = dir => {
    fs.readdirSync(dir, { withFileTypes: true }).forEach(entry => {
      const srcPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(srcPath);
        return;
      }
      if (!entry.name.endsWith('.css')) return;
      const relPath = path.relative(COMPONENTS_SRC, srcPath);
      const destPath = path.join(COMPONENTS_DIST, relPath);
      fs.mkdirSync(path.dirname(destPath), { recursive: true });
      fs.copyFileSync(srcPath, destPath);
    });
  };
  walk(COMPONENTS_SRC);
}

// Component CSS for the React hooks shipped by core-sdk (MarqueeSelection,
// VibeEditPanel, useVibeEdit — all under the vibe-edit feature's ui/ layer).
// tsc does not emit `.css`, so copy each file next to its compiled module in
// dist so the plugin bundler can resolve the side-effect `import './x.css'`.
const HOOK_CSS = [
  path.join('vibe-edit', 'ui', 'MarqueeSelection.css'),
  path.join('vibe-edit', 'ui', 'VibeEditPanel.css'),
  path.join('vibe-edit', 'ui', 'useVibeEdit.css'),
  // VS Code composer (vendored vibes-ui fork). The composer module imports these
  // as side-effects; tsc doesn't emit .css, so mirror them next to the compiled
  // module in dist for the plugin bundler to resolve.
  path.join('vibe-edit', 'ui', 'composer', 'vendor', 'vibes-ui', 'vibes-ui-tokens.css'),
  path.join('vibe-edit', 'ui', 'composer', 'vibes-theme-bridge.css'),
];
const HOOKS_SRC_DIR = path.join('src', 'sdk', 'hooks');
const HOOKS_DIST_DIR = path.join('dist', 'sdk', 'hooks');

HOOK_CSS.forEach(rel => {
  const src = path.join(HOOKS_SRC_DIR, rel);
  const dest = path.join(HOOKS_DIST_DIR, rel);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.copyFileSync(src, dest);
});
