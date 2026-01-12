/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

/**
 * Configuration for E2E test execution
 */
export interface E2ETestConfig {
  /**
   * Path to the plugin repository root
   */
  pluginRepoPath: string;

  /**
   * Path where framework will be downloaded and built
   * Defaults to './tmp/framework'
   */
  frameworkBuildPath?: string;

  /**
   * Path to test specifications
   * Defaults to './e2e/specs'
   */
  testSpecsPath?: string;

  /**
   * Path to test assets (XML metadata files)
   * Defaults to './e2e/assets'
   */
  testAssetsPath?: string;

  /**
   * Path where VSIX will be generated
   * Defaults to './tmp'
   */
  vsixOutputPath?: string;

  /**
   * Framework repository URL
   * Defaults to the official repository
   */
  frameworkRepoUrl?: string;

  /**
   * Branch/tag to use for framework
   * Defaults to 'main'
   */
  frameworkRef?: string;

  /**
   * Whether to use cached framework build if available
   * Defaults to true
   */
  useCachedBuild?: boolean;

  /**
   * Test timeout in milliseconds
   * Defaults to 60000 (60 seconds)
   */
  testTimeout?: number;

  /**
   * Additional VS Code extensions to install during testing
   */
  additionalExtensions?: string[];

  /**
   * Environment variables to pass to tests
   */
  testEnvironment?: Record<string, string>;

  /**
   * Whether to run tests in headless mode
   * Defaults to true
   */
  headless?: boolean;

  /**
   * Chrome driver version to use
   * If not specified, uses latest compatible version
   */
  chromeDriverVersion?: string;
}
