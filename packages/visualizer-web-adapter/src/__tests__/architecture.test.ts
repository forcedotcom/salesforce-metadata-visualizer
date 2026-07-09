/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import * as path from 'path';
import type { ArchitectureConfig } from '@salesforce/metadata-core-sdk/test-helpers';
import { validateArchitecture, reportViolations } from '@salesforce/metadata-core-sdk/test-helpers';

const packageRoot = path.resolve(__dirname, '..', '..');

const config: ArchitectureConfig = {
  suites: {
    noPluginsPackage: {
      description: 'Adapter source must not depend on @salesforce/metadata-plugins at runtime',
      bannedPackages: ['salesforce-metadata-plugins', '@salesforce/metadata-plugins'],
      excludePatterns: ['**/__tests__/**', '**/scripts/**'],
      excludeFiles: [],
      errorMessage:
        'The web adapter does not depend on @salesforce/metadata-plugins at runtime. ' +
        'Plugin React builds are bundled into dist/plugins at build time via ' +
        'scripts/copy-plugin-assets.mjs and read at runtime via BundledPluginAssetReader. ' +
        'This mirrors the VS Code adapter pattern.',
    },
    noVscode: {
      description: 'Web adapter must not depend on the vscode runtime',
      bannedPackages: ['vscode'],
      excludePatterns: ['**/__tests__/**', '**/scripts/**'],
      excludeFiles: [],
      errorMessage: 'Web adapter is browser-host. No vscode imports allowed.',
    },
  },
};

describe('Architecture Tests - Web Adapter', () => {
  describe('Import Restrictions', () => {
    for (const [suiteName, suite] of Object.entries(config.suites)) {
      describe(suiteName, () => {
        it(`should have no violations: ${suite.description}`, async () => {
          const results = await validateArchitecture(packageRoot, config);
          const violations = results[suiteName];
          if (violations.length > 0) {
            throw new Error(reportViolations(suiteName, suite, violations));
          }
        });
      });
    }
  });

  it('should have valid configuration', () => {
    expect(Object.keys(config.suites).length).toBeGreaterThan(0);
    for (const [, suite] of Object.entries(config.suites)) {
      expect(suite.excludePatterns.length).toBeGreaterThanOrEqual(0);
      expect(
        (suite.bannedPackages?.length ?? 0) + (suite.bannedPatterns?.length ?? 0)
      ).toBeGreaterThan(0);
    }
  });
});
