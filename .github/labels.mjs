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
      'Touches a consumer-facing contract or export (core-sdk, framework, web-adapter, vscode commands)',
    paths: [
      'packages/core-sdk/src/index.ts',
      'packages/core-sdk/src/sdk/contracts/**',
      'packages/core-sdk/src/sdk/webviewMessageTypes.ts',
      'packages/core-sdk/src/sdk/utils/HostCommunicationUtils.ts',
      'packages/framework/src/index.ts',
      'packages/visualizer-web-adapter/src/index.ts',
      'packages/visualizer-web-adapter/src/types/**',
      'packages/visualizer-web-adapter/src/WebVisualizationEngine.ts',
      'packages/visualizer-vscode-ext/src/extension.ts',
      'packages/visualizer-vscode-ext/src/activation/registerCommands.ts',
    ],
  },
  {
    name: 'e2e:tests-changed',
    color: 'fbca04',
    description: 'Touches e2e specs, harness, test data, label rules or their tests',
    paths: [
      'packages/e2e/web-adapter/specs/**',
      'packages/e2e/web-adapter/helpers/**',
      'packages/e2e/vscode/specs/**',
      'packages/e2e/vscode/helpers/**',
      'packages/e2e/vscode/setup/**',
      'packages/e2e/vscode/unit/**',
      'packages/e2e/vscode/probe-ext/*.cjs',
      'packages/e2e/shared/**',
      'packages/e2e/test-data/**',
      '.github/labels.mjs',
      '.github/scripts/__tests__/**',
    ],
  },
];
