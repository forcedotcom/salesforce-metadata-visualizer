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

const DEFAULT_IGNORES = [
  'out/**',
  'dist/**',
  'node_modules/**',
  '**/*.config.js',
  'coverage/**',
];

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

const TYPESCRIPT_RULES = {
  'prettier/prettier': 'error',
  '@typescript-eslint/no-unused-vars': [
    'warn',
    { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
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
};

/**
 * Create shared ESLint flat config for TypeScript + Prettier + header + optional Jest.
 */
export function createConfig(options = {}) {
  const {
    tsconfigPath = './tsconfig.json',
    tsconfigRootDir = import.meta.dirname,
    ignores: extraIgnores = [],
    jest: includeJest = true,
    jestTestFiles = ['**/__tests__/**/*.ts', '**/*.test.ts', '**/test/**/*.ts'],
    jestIgnores = [],
    ruleOverrides = {},
    extraConfigs = [],
  } = options;
  const ignores = [...DEFAULT_IGNORES, ...extraIgnores];

  const configs = [
    js.configs.recommended,
    ...tseslint.configs.recommended,
    {
      ignores,
    },
    {
      files: ['**/*.ts'],
      languageOptions: {
        parser: tseslint.parser,
        parserOptions: {
          project: tsconfigPath,
          tsconfigRootDir,
          ecmaVersion: 2020,
          sourceType: 'module',
        },
      },
      plugins: {
        '@typescript-eslint': tseslint.plugin,
        prettier,
        header,
      },
      rules: { ...TYPESCRIPT_RULES, ...ruleOverrides },
    },
  ];

  if (includeJest) {
    const jestBlock = {
      files: jestTestFiles,
      plugins: { jest },
      rules: {
        'jest/padding-around-after-all-blocks': 'error',
        'jest/padding-around-after-each-blocks': 'error',
        'jest/padding-around-before-all-blocks': 'error',
        'jest/padding-around-before-each-blocks': 'error',
        'jest/padding-around-describe-blocks': 'error',
        'jest/padding-around-test-blocks': 'error',
      },
    };
    if (jestIgnores.length > 0) {
      jestBlock.ignores = jestIgnores;
    }
    configs.push(jestBlock);
  }

  return tseslint.config(...configs, ...extraConfigs);
}
