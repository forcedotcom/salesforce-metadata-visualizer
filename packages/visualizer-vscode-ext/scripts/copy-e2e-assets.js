/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

const fs = require('fs');
const path = require('path');

const SRC_DIR = path.join('src', 'test', 'e2e', 'assets');
const DIST_DIR = path.join('out', 'test', 'e2e', 'assets');

fs.mkdirSync(DIST_DIR, { recursive: true });
fs.cpSync(SRC_DIR, DIST_DIR, { recursive: true });
