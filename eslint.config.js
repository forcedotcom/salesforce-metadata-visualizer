/**
 * Copyright (c) 2026, Salesforce, Inc.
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
    ' * Copyright (c) 2026, Salesforce, Inc.',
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
      '**/.vscode-test/**',
      '**/*.config.js',
      '**/*.config.mjs',
      '**/coverage/**',
      '**/playwright-report/**',
      '**/test-results/**',
      '**/__mocks__/**',
      '**/scripts/**',
      '!.github/scripts/**',
      '**/.vscode-test/**',
      'packages/visualizer-vscode-ext/out/**',
      'packages/visualizer-vscode-ext/dist/**',
      '**/.vscode-test/**',
    ],
  },

  // TypeScript files
  {
    files: ['**/*.ts', '**/*.tsx'],
    languageOptions: {
      parser: tseslint.parser,
      parserOptions: {
        project: [
          'packages/core-sdk/tsconfig.lint.json',
          'packages/framework/tsconfig.lint.json',
          'packages/visualizer-vscode-ext/tsconfig.lint.json',
          'packages/visualizer-web-adapter/tsconfig.lint.json',
          'packages/e2e/tsconfig.json',
        ],
        tsconfigRootDir: import.meta.dirname,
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
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-unsafe-function-type': 'off',
      '@typescript-eslint/no-floating-promises': 'off',
      '@typescript-eslint/no-misused-promises': 'off',
      '@typescript-eslint/no-unsafe-assignment': 'error',
      '@typescript-eslint/no-unsafe-member-access': 'error',
      '@typescript-eslint/no-unsafe-call': 'error',
      '@typescript-eslint/no-unsafe-return': 'error',
      '@typescript-eslint/no-unsafe-argument': 'error',
      '@typescript-eslint/require-await': 'off',
      '@typescript-eslint/restrict-template-expressions': 'off',
      'no-console': 'warn',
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

  // Jest rules: all unit tests and test helpers (exclude vscode-ext E2E test/)
  {
    files: [
      'packages/core-sdk/**/__tests__/**/*.ts',
      'packages/core-sdk/**/*.test.ts',
      'packages/core-sdk/**/test-helpers/**/*.ts',
      'packages/framework/**/__tests__/**/*.ts',
      'packages/framework/**/*.test.ts',
      'packages/visualizer-vscode-ext/**/__tests__/**/*.ts',
      'packages/visualizer-vscode-ext/**/*.test.ts',
    ],
    ignores: ['packages/visualizer-vscode-ext/src/test/**'],
    plugins: { jest },
    rules: {
      '@typescript-eslint/no-explicit-any': 'off',
      '@typescript-eslint/no-unsafe-assignment': 'off',
      '@typescript-eslint/no-unsafe-member-access': 'off',
      '@typescript-eslint/no-unsafe-call': 'off',
      '@typescript-eslint/no-unsafe-return': 'off',
      '@typescript-eslint/no-unsafe-argument': 'off',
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
      '@typescript-eslint/no-unsafe-assignment': 'off',
      '@typescript-eslint/no-unsafe-member-access': 'off',
      '@typescript-eslint/no-unsafe-call': 'off',
      '@typescript-eslint/no-unsafe-return': 'off',
      '@typescript-eslint/no-unsafe-argument': 'off',
      'prettier/prettier': 'off',
      'no-console': 'off',
    },
  },

  // Playwright e2e suite (packages/e2e): browser-facing specs + node harness.
  {
    files: ['packages/e2e/**/*.ts'],
    rules: {
      '@typescript-eslint/no-unsafe-assignment': 'off',
      '@typescript-eslint/no-unsafe-member-access': 'off',
      '@typescript-eslint/no-unsafe-call': 'off',
      '@typescript-eslint/no-unsafe-return': 'off',
      '@typescript-eslint/no-unsafe-argument': 'off',
      'no-console': 'off',
    },
  },

  // Playwright e2e suite: no silent loss of coverage, and ESM `.js` import extensions.
  {
    files: ['packages/e2e/**/*.ts'],
    rules: {
      'no-restricted-syntax': [
        'error',
        // A skipped test drops coverage without anyone noticing. Known bug: leave a
        // commented-out test with a `TODO(bug)` note instead.
        {
          selector: 'MemberExpression[property.name=/^(skip|fixme|fail|only)$/]',
          message:
            'No skipped, fixme, fail or only tests (test.skip, testInfo.skip, ...). Comment the test out with a TODO(bug) note instead.',
        },
        {
          selector: 'MemberExpression[computed=true][property.value=/^(skip|fixme|fail|only)$/]',
          message: 'No skipped, fixme, fail or only tests (test["skip"], ...).',
        },
        {
          selector: 'ObjectPattern > Property[key.name=/^(skip|fixme|fail|only)$/]',
          message: 'No skipped, fixme, fail or only tests (const { skip } = test, ...).',
        },
        // An early return makes a test pass without asserting.
        {
          selector:
            "CallExpression[callee.name='test'] > :function > BlockStatement > ReturnStatement[argument=null]",
          message: 'No early return in a test: it passes without asserting.',
        },
        {
          selector:
            "CallExpression[callee.name='test'] > :function > BlockStatement > IfStatement ReturnStatement[argument=null]",
          message: 'No early return in a test: it passes without asserting.',
        },
        {
          selector:
            'ImportDeclaration[source.value=/^\\.{1,2}\\/(?!.*\\.(js|json|css|mjs)$)/], ExportNamedDeclaration[source.value=/^\\.{1,2}\\/(?!.*\\.(js|json|css|mjs)$)/], ExportAllDeclaration[source.value=/^\\.{1,2}\\/(?!.*\\.(js|json|css|mjs)$)/]',
          message: 'Relative imports need an ESM extension (.js, .json, .css or .mjs).',
        },
      ],
    },
  },

  // CI scripts and their node:test files (ESM, Node globals). `**/scripts/**` is
  // ignored above; the labeler is the one scripts dir that is linted.
  {
    files: ['.github/**/*.mjs'],
    languageOptions: {
      sourceType: 'module',
      globals: {
        process: 'readonly',
        console: 'readonly',
        Buffer: 'readonly',
        URL: 'readonly',
        fetch: 'readonly',
        AbortSignal: 'readonly',
        Headers: 'readonly',
        Response: 'readonly',
        DOMException: 'readonly',
        structuredClone: 'readonly',
        setTimeout: 'readonly',
        clearTimeout: 'readonly',
      },
    },
  },

  // The VS Code lane's probe extension: plain CommonJS that VS Code loads by path (no build step).
  {
    files: ['packages/e2e/vscode/probe-ext/**/*.cjs'],
    languageOptions: {
      sourceType: 'commonjs',
      globals: {
        require: 'readonly',
        exports: 'writable',
        process: 'readonly',
        setInterval: 'readonly',
        clearInterval: 'readonly',
        setTimeout: 'readonly',
        clearTimeout: 'readonly',
      },
    },
    rules: {
      '@typescript-eslint/no-require-imports': 'off',
    },
  },

  // Allow console.* in files where it is intentional
  {
    files: [
      'packages/core-sdk/src/sdk/utils/logger.ts', // Console-based logger implementation
      'packages/core-sdk/src/sdk/utils/__tests__/logger.test.ts',
      'packages/core-sdk/src/sdk/utils/errors/ErrorBuilder.ts', // Webview fallback
      'packages/core-sdk/src/sdk/utils/errors/ErrorBoundary.tsx', // React error boundary
      'packages/framework/src/core/HtmlVizGenerator.ts', // Injected webview script
      'packages/framework/src/core/ErrorManager.ts', // Last-resort fallback logging
      'packages/visualizer-vscode-ext/src/visualization/webview/templates/HeaderBarTemplate.ts', // Webview context
    ],
    rules: {
      'no-console': 'off',
    },
  }
);
