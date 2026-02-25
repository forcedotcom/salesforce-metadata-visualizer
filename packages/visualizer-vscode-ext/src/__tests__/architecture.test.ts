/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import * as path from 'path';
import type { ArchitectureConfig } from '@salesforce/metadata-core-sdk/test-helpers';
import { validateArchitecture, reportViolations } from '@salesforce/metadata-core-sdk/test-helpers';

const packageRoot = path.resolve(__dirname, '..');

const config: ArchitectureConfig = {
  suites: {
    noNodeModules: {
      description: 'Extension should use VSCode API or framework abstractions',
      bannedPackages: ['fs', 'node:fs', 'path', 'node:path'],
      excludePatterns: [
        '**/__tests__/**',
        '__tests__/**',
        '**/test/**',
        'test/**',
        '**/scripts/**',
        '**/*.config.{ts,js,mjs}',
      ],
      excludeFiles: [
        'visualization/VSCodeVisualizationEngine.ts',
        'adapters/VisualizerPlatformContext.ts',
        'adapters/VisualizerFileSystem.ts',
        'activation/registerListeners.ts',
      ],
      errorMessage: 'Use VSCode API (e.g. workspace.fs) or framework abstractions instead.',
    },
    noPluginImports: {
      description: 'Extension should not directly import plugins',
      bannedPackages: ['salesforce-metadata-plugins', '@salesforce/metadata-plugins'],
      excludePatterns: ['**/__tests__/**', '**/test/**'],
      excludeFiles: [],
      errorMessage: 'Plugins are loaded by the framework; do not import directly.',
    },
  },
};

describe('Architecture Tests - VSCode Extension', () => {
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
