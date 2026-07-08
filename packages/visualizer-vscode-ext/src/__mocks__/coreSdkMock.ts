/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

/**
 * Canonical mock shapes for @salesforce/metadata-core-sdk used across visualizer-vscode-ext tests.
 *
 * Copy the relevant entries into your jest.mock() inline factory:
 *
 *   jest.mock('@salesforce/metadata-core-sdk', () => ({
 *     Logger: jest.fn().mockImplementation(() => ({
 *       info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn(),
 *     })),
 *   }));
 */
export const mockLogger = () => ({
  info: jest.fn(),
  warn: jest.fn(),
  error: jest.fn(),
  debug: jest.fn(),
});

export const mockTelemetrySpan = () => ({
  end: jest.fn(),
  recordError: jest.fn(),
});
