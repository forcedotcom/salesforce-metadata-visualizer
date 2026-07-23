/**
 * Copyright (c) 2025, Salesforce, Inc.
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
];
const HOOKS_SRC_DIR = path.join('src', 'sdk', 'hooks');
const HOOKS_DIST_DIR = path.join('dist', 'sdk', 'hooks');

HOOK_CSS.forEach(rel => {
  const src = path.join(HOOKS_SRC_DIR, rel);
  const dest = path.join(HOOKS_DIST_DIR, rel);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.copyFileSync(src, dest);
});
