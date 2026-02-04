/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import { createConfig } from '../core-sdk/eslint.base.js';

export default createConfig({
  tsconfigPath: './tsconfig.json',
  tsconfigRootDir: import.meta.dirname,
  ignores: ['scripts/**/*.js'],
  jest: true,
  jestTestFiles: ['**/__tests__/**/*.ts', '**/*.test.ts'],
  jestIgnores: ['**/test/**/*.ts'],
  extraConfigs: [
    {
      files: ['src/test/**/*.ts'],
      rules: {
        '@typescript-eslint/no-explicit-any': 'off',
        '@typescript-eslint/no-unused-vars': 'off',
        'prettier/prettier': 'off',
      },
    },
  ],
});
