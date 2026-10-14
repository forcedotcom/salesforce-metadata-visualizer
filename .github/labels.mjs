/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

/**
 * labels.mjs — Central definition of all repository PR labels.
 *
 * Single source of truth. Each entry defines a label's name, color, and
 * description. An optional `paths` array of glob patterns makes the label
 * auto-applied to a PR when it touches a matching file (and removed when it
 * no longer does). Labels without `paths` are managed manually — they are
 * only defined here so colors/descriptions stay consistent.
 *
 * Consumed by .github/scripts/label-pr.mjs.
 */

export const labels = [
  {
    name: 'contract:consumer-shapes-changed',
    color: 'b60205',
    description:
      'Touches a consumer contract (core-sdk types + messages, web-adapter API, vscode-ext manifest)',
    paths: [
      'packages/core-sdk/src/sdk/contracts/**',
      'packages/core-sdk/src/sdk/webviewMessageTypes.ts',
      'packages/core-sdk/src/sdk/utils/HostCommunicationUtils.ts',
      'packages/visualizer-web-adapter/src/types/**',
      'packages/visualizer-web-adapter/src/WebVisualizationEngine.ts',
      'packages/visualizer-vscode-ext/package.json',
    ],
  },
  {
    name: 'e2e:tests-changed',
    color: 'fbca04',
    description: 'Touches the e2e gate: specs, harness, test data, lint, CI or labeler',
    paths: [
      'packages/e2e/playwright/specs/**',
      'packages/e2e/playwright/helpers/**',
      'packages/e2e/playwright/playwright.config.ts',
      'packages/e2e/test-data/**',
      'packages/e2e/package.json',
      'packages/e2e/tsconfig.json',
      'eslint.config.js',
      '.github/workflows/engineE2E.yml',
      '.github/workflows/prLabeler.yml',
      '.github/labels.mjs',
      '.github/scripts/**',
    ],
  },
];
