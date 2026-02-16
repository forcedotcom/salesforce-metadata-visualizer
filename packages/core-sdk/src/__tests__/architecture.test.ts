/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import * as path from 'path';
import type { ArchitectureConfig } from '../sdk/utils/test-helpers';
import { validateArchitecture, reportViolations } from '../sdk/utils/test-helpers';

const packageRoot = path.resolve(__dirname, '..');

const config: ArchitectureConfig = {
  suites: {
    noNodeModules: {
      description: 'Core SDK should not import Node.js modules directly',
      bannedPackages: ['fs', 'node:fs', 'path', 'node:path'],
      excludePatterns: [
        '**/__tests__/**',
        '__tests__/**',
        '**/__mocks__/**',
        'sdk/utils/test-helpers/**',
        '**/*.test.{ts,js}',
        '**/scripts/**',
        '**/*.config.{ts,js,mjs}',
      ],
      excludeFiles: ['sdk/utils/vizDependentPathsHelper.ts'],
      errorMessage: 'Use platform abstractions (e.g., IPlatformContext.fileSystem) instead.',
    },
    noPluginImports: {
      description: 'Core SDK must not import from plugins package',
      bannedPackages: ['salesforce-metadata-plugins', '@salesforce/metadata-plugins'],
      excludePatterns: ['**/__tests__/**'],
      excludeFiles: [],
      errorMessage: 'Core SDK must remain independent of plugins.',
    },
  },
};

describe('Architecture Tests - Core SDK', () => {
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
