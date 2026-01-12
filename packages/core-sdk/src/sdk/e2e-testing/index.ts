/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

/**
 * E2E Testing SDK for Salesforce Metadata Visualizer
 *
 * This SDK enables plugin developers to run end-to-end tests in their own repository
 * without needing access to the main framework repository.
 *
 * Key features:
 * - Downloads and builds latest framework automatically
 * - Packages extension with plugin code
 * - Provides utilities for VS Code extension testing
 * - Manages test assets and metadata files
 */

export { E2ETestRunner } from './E2ETestRunner.js';
export { FrameworkBuilder } from './FrameworkBuilder.js';
export { VSIXPackager } from './VSIXPackager.js';
export { TestAssetManager } from './TestAssetManager.js';

export type { E2ETestConfig } from './types/E2ETestConfig.js';
export type { FrameworkBuildResult } from './types/FrameworkBuildResult.js';
export type { TestRunResult } from './types/TestRunResult.js';
export type { VSIXPackageResult } from './types/VSIXPackageResult.js';
