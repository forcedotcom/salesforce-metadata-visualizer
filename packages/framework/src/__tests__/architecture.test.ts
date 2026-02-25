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
    noPluginImports: {
      description: 'Framework should not statically import plugins',
      bannedPackages: ['salesforce-metadata-plugins', '@salesforce/metadata-plugins'],
      excludePatterns: ['**/__tests__/**', '__tests__/**', '**/scripts/**'],
      excludeFiles: [
        'core/HtmlVizGenerator.ts',
        'core/VisualizationEngine.ts',
        'core/PluginManager.ts',
      ],
      errorMessage:
        'Framework loads plugins dynamically; do not statically import from plugins package.',
    },
    noNodeModules: {
      description: 'Framework should not import Node.js fs directly',
      bannedPackages: ['fs', 'node:fs'],
      excludePatterns: ['**/__tests__/**', '__tests__/**', '**/scripts/**'],
      excludeFiles: ['core/HtmlVizGenerator.ts', 'core/VisualizationEngine.ts'],
      errorMessage: 'Use platform abstractions or approved APIs instead of direct fs.',
    },
  },
};

describe('Architecture Tests - Framework', () => {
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
