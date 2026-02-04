/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import { createConfig } from './eslint.base.js';

export default createConfig({
  tsconfigPath: './tsconfig.json',
  tsconfigRootDir: import.meta.dirname,
  ignores: [],
  jest: false,
});
