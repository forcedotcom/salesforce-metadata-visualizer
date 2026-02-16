/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import prettier from 'eslint-plugin-prettier';
import header from '@tony.ganchev/eslint-plugin-header';
import jest from 'eslint-plugin-jest';

const HEADER_RULE = [
  'error',
  'block',
  [
    '*',
    ' * Copyright (c) 2025, Salesforce, Inc.',
    ' * All rights reserved.',
    ' * Licensed under the BSD 3-Clause license.',
    ' * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause',
    ' *',
  ],
];

export default tseslint.config(
  js.configs.recommended,
  ...tseslint.configs.recommended,

  {
    ignores: [
      '**/out/**',
      '**/dist/**',
      '**/node_modules/**',
      '**/*.config.js',
      '**/*.config.mjs',
      '**/coverage/**',
      '**/__mocks__/**',
      '**/scripts/**',
      'packages/visualizer-vscode-ext/out/**',
      'packages/visualizer-vscode-ext/dist/**',
    ],
  },

  // TypeScript files
  {
    files: ['**/*.ts'],
    languageOptions: {
      parser: tseslint.parser,
      parserOptions: {
        projectService: {
          tsconfigRootDir: import.meta.dirname,
          allowDefaultProject: [
            'packages/core-sdk/src/__tests__/*.ts',
            'packages/core-sdk/src/*/*/__tests__/*.ts',
            'packages/framework/src/__tests__/*.ts',
            'packages/framework/src/core/__tests__/*.ts',
            'packages/visualizer-vscode-ext/src/__tests__/*.ts',
          ],
        },
        ecmaVersion: 2020,
        sourceType: 'module',
      },
    },
    plugins: {
      '@typescript-eslint': tseslint.plugin,
      prettier,
      header,
    },
    rules: {
      'prettier/prettier': 'error',
      '@typescript-eslint/no-unused-vars': [
        'warn',
        {
          argsIgnorePattern: '^_',
          varsIgnorePattern: '^_',
        },
      ],
      '@typescript-eslint/explicit-function-return-type': 'off',
      '@typescript-eslint/explicit-module-boundary-types': 'off',
      '@typescript-eslint/no-explicit-any': 'off',
      '@typescript-eslint/no-unsafe-function-type': 'off',
      '@typescript-eslint/no-floating-promises': 'off',
      '@typescript-eslint/no-misused-promises': 'off',
      '@typescript-eslint/no-unsafe-assignment': 'off',
      '@typescript-eslint/no-unsafe-member-access': 'off',
      '@typescript-eslint/no-unsafe-call': 'off',
      '@typescript-eslint/no-unsafe-return': 'off',
      '@typescript-eslint/no-unsafe-argument': 'off',
      '@typescript-eslint/require-await': 'off',
      '@typescript-eslint/restrict-template-expressions': 'off',
      'no-console': 'off',
      'no-debugger': 'error',
      'prefer-const': 'error',
      'no-var': 'error',
      eqeqeq: ['error', 'always'],
      curly: ['error', 'all'],
      complexity: 'off',
      'max-lines-per-function': 'off',
      'max-depth': 'off',
      'header/header': HEADER_RULE,
    },
  },

  // Jest rules: framework and visualizer-vscode-ext unit tests only (exclude vscode-ext E2E test/)
  {
    files: [
      'packages/framework/**/__tests__/**/*.ts',
      'packages/framework/**/*.test.ts',
      'packages/visualizer-vscode-ext/**/__tests__/**/*.ts',
      'packages/visualizer-vscode-ext/**/*.test.ts',
    ],
    ignores: ['packages/visualizer-vscode-ext/src/test/**'],
    plugins: { jest },
    rules: {
      'jest/padding-around-after-all-blocks': 'error',
      'jest/padding-around-after-each-blocks': 'error',
      'jest/padding-around-before-all-blocks': 'error',
      'jest/padding-around-before-each-blocks': 'error',
      'jest/padding-around-describe-blocks': 'error',
      'jest/padding-around-test-blocks': 'error',
    },
  },

  // Relaxed rules for visualizer-vscode-ext E2E test files
  {
    files: ['packages/visualizer-vscode-ext/src/test/**/*.ts'],
    rules: {
      '@typescript-eslint/no-explicit-any': 'off',
      '@typescript-eslint/no-unused-vars': 'off',
      'prettier/prettier': 'off',
    },
  }
);
