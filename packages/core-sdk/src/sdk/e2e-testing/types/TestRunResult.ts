/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

/**
 * Result of E2E test execution
 */
export interface TestRunResult {
  /**
   * Whether all tests passed
   */
  success: boolean;

  /**
   * Total number of tests executed
   */
  totalTests: number;

  /**
   * Number of tests that passed
   */
  passedTests: number;

  /**
   * Number of tests that failed
   */
  failedTests: number;

  /**
   * Number of tests that were skipped
   */
  skippedTests: number;

  /**
   * Test execution duration in milliseconds
   */
  duration: number;

  /**
   * Path to test results file (if generated)
   */
  resultsFile?: string;

  /**
   * Test failures with details
   */
  failures: TestFailure[];

  /**
   * Test execution logs
   */
  logs: string[];
}

/**
 * Details about a test failure
 */
export interface TestFailure {
  /**
   * Name of the failing test
   */
  testName: string;

  /**
   * Error message
   */
  error: string;

  /**
   * Stack trace
   */
  stackTrace?: string;

  /**
   * Screenshot path if available
   */
  screenshot?: string;
}
