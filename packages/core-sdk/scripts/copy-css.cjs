/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

const fs = require('fs');
const path = require('path');

// Design-system platform CSS.
const SRC_DIR = path.join('src', 'sdk', 'design-system');
const DIST_DIR = path.join('dist', 'sdk', 'design-system');

fs.mkdirSync(DIST_DIR, { recursive: true });

fs.readdirSync(SRC_DIR)
  .filter(file => file.endsWith('-design-system.css'))
  .forEach(file => {
    fs.copyFileSync(path.join(SRC_DIR, file), path.join(DIST_DIR, file));
  });

// Component CSS for the React hooks shipped by core-sdk (MarqueeSelection,
// VibeEditPanel, useVibeEdit). tsc does not emit `.css`, so copy each file
// next to its compiled module in dist so the plugin bundler can resolve the
// side-effect `import './x.css'`.
const HOOK_CSS = [
  path.join('selection', 'MarqueeSelection.css'),
  path.join('vibeEdit', 'VibeEditPanel.css'),
  path.join('useVibeEdit.css'),
];
const HOOKS_SRC_DIR = path.join('src', 'sdk', 'hooks');
const HOOKS_DIST_DIR = path.join('dist', 'sdk', 'hooks');

HOOK_CSS.forEach(rel => {
  const src = path.join(HOOKS_SRC_DIR, rel);
  const dest = path.join(HOOKS_DIST_DIR, rel);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.copyFileSync(src, dest);
});
