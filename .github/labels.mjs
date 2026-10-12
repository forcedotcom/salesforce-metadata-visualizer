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
      'Touches a consumer-facing contract (core-sdk contracts / message types, web-adapter API, vscode commands)',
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
    description: 'Touches e2e specs or harness',
    paths: [
      'packages/e2e/playwright/specs/**',
      'packages/e2e/playwright/helpers/**',
      'packages/e2e/playwright/playwright.config.ts',
    ],
  },
];
