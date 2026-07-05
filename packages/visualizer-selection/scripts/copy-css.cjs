/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

// tsc does not emit `.css`, so copy each stylesheet next to its compiled module
// in dist. The plugin bundler resolves the side-effect `import './x.css'` from
// there. Every styled component in this package MUST be listed here or its CSS
// will silently not ship (a known vibe-edit invariant).
const fs = require('fs');
const path = require('path');

const CSS_FILES = [
  path.join('useVibeEdit.css'),
  path.join('vibeEdit', 'VibeEditPanel.css'),
  path.join('selection', 'MarqueeSelection.css'),
];

const SRC_DIR = 'src';
const DIST_DIR = 'dist';

CSS_FILES.forEach(rel => {
  const src = path.join(SRC_DIR, rel);
  const dest = path.join(DIST_DIR, rel);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.copyFileSync(src, dest);
});
