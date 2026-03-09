/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

const fs = require('fs');
const path = require('path');

const SRC_DIR = path.join('src', 'sdk', 'design-system');
const DIST_DIR = path.join('dist', 'sdk', 'design-system');

fs.mkdirSync(DIST_DIR, { recursive: true });

fs.readdirSync(SRC_DIR)
  .filter(file => file.endsWith('-design-system.css'))
  .forEach(file => {
    fs.copyFileSync(path.join(SRC_DIR, file), path.join(DIST_DIR, file));
  });
