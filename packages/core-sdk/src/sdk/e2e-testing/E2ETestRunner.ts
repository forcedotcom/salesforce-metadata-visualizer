/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import * as fs from 'fs';
import * as path from 'path';
import { exec } from 'child_process';
import { promisify } from 'util';
import { FrameworkBuilder } from './FrameworkBuilder.js';
import { VSIXPackager } from './VSIXPackager.js';
import { TestAssetManager } from './TestAssetManager.js';
import type { E2ETestConfig } from './types/E2ETestConfig.js';
import type { TestRunResult } from './types/TestRunResult.js';

const execAsync = promisify(exec);

/**
 * Main orchestrator for E2E test execution in plugin repositories
 */
export class E2ETestRunner {
  private config: E2ETestConfig;
  private frameworkBuilder: FrameworkBuilder;
  private vsixPackager: VSIXPackager;
  private testAssetManager: TestAssetManager;
  private logs: string[] = [];

  constructor(config: E2ETestConfig) {
    this.config = this.validateAndNormalizeConfig(config);
    this.frameworkBuilder = new FrameworkBuilder(this.config);
    this.vsixPackager = new VSIXPackager(this.config);
    this.testAssetManager = new TestAssetManager(this.config);
  }

  /**
   * Runs the complete E2E test suite
   */
  async runTests(): Promise<TestRunResult> {
    const startTime = Date.now();
    this.log('Starting E2E test execution...');

    try {
      // Step 1: Validate test environment
      await this.validateTestEnvironment();

      // Step 2: Build framework
      this.log('Building framework...');
      const buildResult = await this.frameworkBuilder.buildFramework();
      if (!buildResult.success) {
        throw new Error(`Framework build failed: ${buildResult.error}`);
      }

      // Step 3: Package VSIX
      this.log('Packaging VSIX...');
      const packageResult = await this.vsixPackager.packageVSIX(buildResult.frameworkPath);
      if (!packageResult.success) {
        throw new Error(`VSIX packaging failed: ${packageResult.error}`);
      }

      // Step 4: Setup test environment
      const testEnvPath = await this.setupTestEnvironment(packageResult.vsixPath);

      // Step 5: Run E2E tests
      this.log('Executing E2E tests...');
      const testResult = await this.executeTests(testEnvPath);

      this.log('E2E test execution completed');
      return testResult;
    } catch (error) {
      this.log(`E2E test execution failed: ${error}`);
      return this.createFailureResult(startTime, error as Error);
    }
  }

  /**
   * Validates the test environment and configuration
   */
  private async validateTestEnvironment(): Promise<void> {
    this.log('Validating test environment...');

    // Check if plugin repository exists
    if (!fs.existsSync(this.config.pluginRepoPath)) {
      throw new Error(`Plugin repository not found: ${this.config.pluginRepoPath}`);
    }

    // Check if test specs exist
    const specsPath = path.resolve(
      this.config.pluginRepoPath,
      this.config.testSpecsPath || './e2e/specs'
    );
    if (!fs.existsSync(specsPath)) {
      throw new Error(
        `Test specs directory not found: ${specsPath}. Please create E2E test specifications.`
      );
    }

    // Check for test specifications
    const testFiles = fs
      .readdirSync(specsPath)
      .filter((file) => file.endsWith('.e2e.ts') || file.endsWith('.e2e.js'));
    if (testFiles.length === 0) {
      throw new Error(
        `No E2E test files found in ${specsPath}. Expected files ending with .e2e.ts or .e2e.js`
      );
    }

    // Validate test assets
    const assetValidation = this.testAssetManager.validateTestAssets();
    if (!assetValidation.isValid) {
      this.log('Test assets validation warnings:');
      assetValidation.errors.forEach((error) => this.log(`  - ${error}`));
    }

    // Check required dependencies
    await this.checkRequiredDependencies();

    this.log('Test environment validation completed');
  }

  /**
   * Checks if required dependencies are available
   */
  private async checkRequiredDependencies(): Promise<void> {
    const requiredCommands = ['git', 'npm', 'node'];

    for (const cmd of requiredCommands) {
      try {
        await execAsync(`which ${cmd}`);
      } catch (error) {
        throw new Error(`Required command not found: ${cmd}`);
      }
    }

    // Check Node.js version
    const { stdout: nodeVersion } = await execAsync('node --version');
    const majorVersion = parseInt(nodeVersion.replace('v', '').split('.')[0]);
    if (majorVersion < 18) {
      throw new Error(`Node.js version 18+ required, found: ${nodeVersion}`);
    }
  }

  /**
   * Sets up the test environment
   */
  private async setupTestEnvironment(vsixPath: string): Promise<string> {
    this.log('Setting up test environment...');

    const testEnvPath = path.join(this.config.pluginRepoPath, 'tmp', 'test-env');

    // Clean and create test environment directory
    if (fs.existsSync(testEnvPath)) {
      await execAsync(`rm -rf "${testEnvPath}"`);
    }
    fs.mkdirSync(testEnvPath, { recursive: true });

    // Copy test assets to test workspace
    const workspacePath = path.join(testEnvPath, 'workspace');
    fs.mkdirSync(workspacePath, { recursive: true });

    try {
      this.testAssetManager.copyAssetsToTestEnvironment(workspacePath);
    } catch (error) {
      this.log(`Warning: Could not copy test assets: ${error}`);
    }

    // Download VS Code and ChromeDriver using extest
    await this.setupExtensionTestTools(testEnvPath);

    // Install the packaged VSIX
    await this.installVSIX(vsixPath, testEnvPath);

    this.log('Test environment setup completed');
    return testEnvPath;
  }

  /**
   * Sets up VS Code extension test tools
   */
  private async setupExtensionTestTools(testEnvPath: string): Promise<void> {
    this.log('Setting up VS Code and ChromeDriver...');

    // Download VS Code test instance
    await execAsync(`npx extest get-vscode --storage "${testEnvPath}"`, {
      cwd: this.config.pluginRepoPath,
    });

    // Download ChromeDriver
    if (this.config.chromeDriverVersion) {
      await execAsync(
        `npx extest get-chromedriver --storage "${testEnvPath}" --version=${this.config.chromeDriverVersion}`,
        { cwd: this.config.pluginRepoPath }
      );
    } else {
      await execAsync(`npx extest get-chromedriver --storage "${testEnvPath}"`, {
        cwd: this.config.pluginRepoPath,
      });
    }
  }

  /**
   * Installs the VSIX file in the test VS Code instance
   */
  private async installVSIX(vsixPath: string, testEnvPath: string): Promise<void> {
    this.log(`Installing VSIX: ${vsixPath}`);

    // Install the extension
    await execAsync(`npx extest install-vsix -f "${vsixPath}" --storage "${testEnvPath}"`, {
      cwd: this.config.pluginRepoPath,
    });

    // Install additional extensions if specified
    if (this.config.additionalExtensions) {
      for (const extension of this.config.additionalExtensions) {
        this.log(`Installing additional extension: ${extension}`);
        await execAsync(`npx extest install-extension "${extension}" --storage "${testEnvPath}"`, {
          cwd: this.config.pluginRepoPath,
        });
      }
    }
  }

  /**
   * Executes the E2E tests
   */
  private async executeTests(testEnvPath: string): Promise<TestRunResult> {
    const startTime = Date.now();

    try {
      // Use the compiled test files in dist directory
      const distSpecsPath = path.resolve(this.config.pluginRepoPath, './e2e/dist/specs');
      const testPattern = path.join(distSpecsPath, '*.e2e.js');

      // Set up environment variables
      const testEnv: Record<string, string> = {
        ...process.env,
        VSCODE_TEST_TIMEOUT: this.config.testTimeout?.toString() || '60000',
        ...this.config.testEnvironment,
      };

      if (this.config.headless) {
        testEnv.DISPLAY = ':99'; // Xvfb display for headless mode
      }

      // Run tests using extest
      const workspacePath = path.join(testEnvPath, 'workspace');
      const testCmd = `npx extest run-tests "${testPattern}" --storage "${testEnvPath}" --open_resource "${workspacePath}"`;

      this.log(`Executing: ${testCmd}`);
      const { stdout, stderr } = await execAsync(testCmd, {
        cwd: this.config.pluginRepoPath,
        env: testEnv,
        timeout: (this.config.testTimeout || 60000) * 2, // Allow extra time for setup
      });

      // Parse test results
      return this.parseTestResults(stdout, stderr, startTime);
    } catch (error) {
      this.log(`Test execution error: ${error}`);
      return this.createFailureResult(startTime, error as Error);
    }
  }

  /**
   * Parses test results from extest output
   */
  private parseTestResults(stdout: string, stderr: string, startTime: number): TestRunResult {
    const duration = Date.now() - startTime;
    const allOutput = stdout + stderr;

    // Basic parsing of test results
    // This would need to be enhanced based on actual extest output format
    const passedMatch = allOutput.match(/(\d+) passing/);
    const failedMatch = allOutput.match(/(\d+) failing/);

    const passedTests = passedMatch ? parseInt(passedMatch[1]) : 0;
    const failedTests = failedMatch ? parseInt(failedMatch[1]) : 0;
    const totalTests = passedTests + failedTests;

    const success = failedTests === 0 && totalTests > 0;

    // Extract failures (this would need more sophisticated parsing)
    const failures = this.extractFailures(allOutput);

    return {
      success,
      totalTests,
      passedTests,
      failedTests,
      skippedTests: 0, // Would need to parse this from output
      duration,
      failures,
      logs: [...this.logs, stdout, stderr],
    };
  }

  /**
   * Extracts failure information from test output
   */
  private extractFailures(
    output: string
  ): Array<{ testName: string; error: string; stackTrace?: string }> {
    const failures: Array<{ testName: string; error: string; stackTrace?: string }> = [];

    // This is a simplified implementation
    // In a real implementation, you'd parse the test framework's output format
    const failureMatches = output.match(/\d+\) (.+?)\n(.+?)(?=\n\n|\n\d+\)|$)/gs);

    if (failureMatches) {
      for (const match of failureMatches) {
        const lines = match.split('\n');
        const testName = lines[0]?.replace(/\d+\) /, '') || 'Unknown test';
        const error = lines[1] || 'Unknown error';

        failures.push({
          testName,
          error,
          stackTrace: lines.slice(2).join('\n'),
        });
      }
    }

    return failures;
  }

  /**
   * Creates a failure result
   */
  private createFailureResult(startTime: number, error: Error): TestRunResult {
    return {
      success: false,
      totalTests: 0,
      passedTests: 0,
      failedTests: 0,
      skippedTests: 0,
      duration: Date.now() - startTime,
      failures: [
        {
          testName: 'E2E Test Setup',
          error: error.message,
        },
      ],
      logs: [...this.logs],
    };
  }

  /**
   * Validates and normalizes configuration
   */
  private validateAndNormalizeConfig(config: E2ETestConfig): E2ETestConfig {
    if (!config.pluginRepoPath) {
      throw new Error('pluginRepoPath is required');
    }

    // Ensure pluginRepoPath is absolute
    const pluginRepoPath = path.resolve(config.pluginRepoPath);

    // Validate plugin repository exists
    if (!fs.existsSync(pluginRepoPath)) {
      throw new Error(`Plugin repository path does not exist: ${pluginRepoPath}`);
    }

    // Check if it's a valid plugin repository
    const packageJsonPath = path.join(pluginRepoPath, 'package.json');
    if (!fs.existsSync(packageJsonPath)) {
      throw new Error(`No package.json found in plugin repository: ${pluginRepoPath}`);
    }

    // Set intelligent defaults
    const normalized: E2ETestConfig = {
      // Required
      pluginRepoPath,

      // Framework configuration with smart defaults
      frameworkRepoUrl: config.frameworkRepoUrl || this.getDefaultFrameworkRepo(pluginRepoPath),
      frameworkRef: config.frameworkRef || 'main',

      // Paths (relative to plugin repo)
      frameworkBuildPath: config.frameworkBuildPath || './tmp/framework',
      testSpecsPath: config.testSpecsPath || './e2e/specs',
      testAssetsPath: config.testAssetsPath || './e2e/assets',
      vsixOutputPath: config.vsixOutputPath || './tmp',

      // Test execution settings
      useCachedBuild: config.useCachedBuild !== false, // Default to true
      testTimeout: config.testTimeout || 60000,
      headless: config.headless !== false, // Default to true
      chromeDriverVersion: config.chromeDriverVersion,

      // Extensions and environment
      additionalExtensions: config.additionalExtensions || [],
      testEnvironment: {
        NODE_ENV: 'test',
        ...config.testEnvironment,
      },
    };

    this.log(`Configuration normalized for plugin repo: ${normalized.pluginRepoPath}`);
    return normalized;
  }

  /**
   * Gets default framework repository URL
   */
  private getDefaultFrameworkRepo(pluginRepoPath: string): string {
    // Try to detect if we're in a monorepo setup
    const possibleFrameworkPath = path.resolve(pluginRepoPath, '../salesforce-metadata-visualizer');

    if (fs.existsSync(possibleFrameworkPath)) {
      console.log('Detected local framework repository in monorepo setup');
      return possibleFrameworkPath;
    }

    // Fallback to remote repository
    return 'https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer.git';
  }

  /**
   * Logs a message
   */
  private log(message: string): void {
    const timestamp = new Date().toISOString();
    const logMessage = `[${timestamp}] E2ETestRunner: ${message}`;
    this.logs.push(logMessage);
    console.log(logMessage);
  }
}
