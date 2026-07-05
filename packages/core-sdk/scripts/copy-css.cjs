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

// NOTE: the vibe-edit hook CSS (MarqueeSelection/VibeEditPanel/useVibeEdit) that
// used to be copied here now ships from @salesforce/metadata-visualizer-selection,
// which has its own scripts/copy-css.cjs. core-sdk no longer carries that CSS.
