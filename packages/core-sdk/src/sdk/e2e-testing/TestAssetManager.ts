/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import * as fs from 'fs';
import * as path from 'path';
import type { E2ETestConfig } from './types/E2ETestConfig.js';

/**
 * Manages test assets and metadata files for E2E testing
 */
export class TestAssetManager {
  private config: E2ETestConfig;

  constructor(config: E2ETestConfig) {
    this.config = config;
  }

  /**
   * Initializes the test assets directory structure
   */
  initializeTestAssets(): void {
    const assetsPath = this.getTestAssetsPath();

    // Create directory structure
    this.ensureDirectoryExists(assetsPath);
    this.ensureDirectoryExists(path.join(assetsPath, 'objects'));
    this.ensureDirectoryExists(path.join(assetsPath, 'flows'));
    this.ensureDirectoryExists(path.join(assetsPath, 'flexipages'));
    this.ensureDirectoryExists(path.join(assetsPath, 'permissionsets'));

    // Create README file explaining the structure
    this.createAssetsReadme(assetsPath);

    // Create sample metadata files if they don't exist
    this.createSampleMetadataFiles(assetsPath);
  }

  /**
   * Gets the test assets path
   */
  getTestAssetsPath(): string {
    return path.resolve(this.config.pluginRepoPath, this.config.testAssetsPath || './e2e/assets');
  }

  /**
   * Gets all metadata files for a specific type
   */
  getMetadataFiles(metadataType: string): string[] {
    const assetsPath = this.getTestAssetsPath();
    const typePath = path.join(assetsPath, metadataType);

    if (!fs.existsSync(typePath)) {
      return [];
    }

    return fs
      .readdirSync(typePath)
      .filter((file) => file.endsWith('.xml') || file.endsWith('-meta.xml'))
      .map((file) => path.join(typePath, file));
  }

  /**
   * Validates that test assets exist and are valid
   */
  validateTestAssets(): { isValid: boolean; errors: string[] } {
    const errors: string[] = [];
    const assetsPath = this.getTestAssetsPath();

    // Check if assets directory exists
    if (!fs.existsSync(assetsPath)) {
      errors.push(`Test assets directory does not exist: ${assetsPath}`);
      return { isValid: false, errors };
    }

    // Check for at least one metadata file
    const metadataTypes = ['objects', 'flows', 'flexipages', 'permissionsets'];
    let hasAnyMetadata = false;

    for (const type of metadataTypes) {
      const files = this.getMetadataFiles(type);
      if (files.length > 0) {
        hasAnyMetadata = true;

        // Validate XML files are parseable
        for (const file of files) {
          try {
            const content = fs.readFileSync(file, 'utf8');
            // Basic XML validation - check if it's valid XML structure
            if (!content.trim().startsWith('<?xml')) {
              errors.push(`Invalid XML file (missing XML declaration): ${file}`);
            }
          } catch (error) {
            errors.push(`Cannot read metadata file: ${file} - ${error}`);
          }
        }
      }
    }

    if (!hasAnyMetadata) {
      errors.push('No metadata files found in test assets directory');
    }

    return { isValid: errors.length === 0, errors };
  }

  /**
   * Copies test assets to the test environment
   */
  copyAssetsToTestEnvironment(testWorkspacePath: string): void {
    const assetsPath = this.getTestAssetsPath();
    const targetPath = path.join(testWorkspacePath, 'metadata');

    if (!fs.existsSync(assetsPath)) {
      throw new Error(`Test assets directory not found: ${assetsPath}`);
    }

    // Create target directory
    this.ensureDirectoryExists(targetPath);

    // Copy all metadata files maintaining directory structure
    this.copyDirectoryRecursively(assetsPath, targetPath);
  }

  /**
   * Ensures a directory exists
   */
  private ensureDirectoryExists(dirPath: string): void {
    if (!fs.existsSync(dirPath)) {
      fs.mkdirSync(dirPath, { recursive: true });
    }
  }

  /**
   * Creates the README file for assets directory
   */
  private createAssetsReadme(assetsPath: string): void {
    const readmePath = path.join(assetsPath, 'README.md');

    if (fs.existsSync(readmePath)) {
      return; // Don't overwrite existing README
    }

    const readmeContent = `# E2E Test Assets

This directory contains Salesforce metadata files used for end-to-end testing.

## Directory Structure

- \`objects/\` - Custom object metadata files (.object-meta.xml)
- \`flows/\` - Flow metadata files (.flow-meta.xml)
- \`flexipages/\` - FlexiPage metadata files (.flexipage-meta.xml)
- \`permissionsets/\` - Permission set metadata files (.permissionset-meta.xml)

## File Naming Convention

Follow Salesforce metadata naming conventions:
- Objects: \`CustomObject__c.object-meta.xml\`
- Flows: \`FlowName.flow-meta.xml\`
- FlexiPages: \`PageName.flexipage-meta.xml\`
- Permission Sets: \`PermissionSetName.permissionset-meta.xml\`

## Usage in Tests

These files are automatically copied to the test workspace during E2E test execution.
Tests can reference these files to verify visualization functionality.

## Adding New Test Assets

1. Place your metadata XML files in the appropriate subdirectory
2. Ensure files follow Salesforce metadata format
3. Reference the files in your E2E test specifications
`;

    fs.writeFileSync(readmePath, readmeContent);
  }

  /**
   * Creates sample metadata files if they don't exist
   */
  private createSampleMetadataFiles(assetsPath: string): void {
    // Create sample custom object
    const objectPath = path.join(assetsPath, 'objects', 'TestObject__c.object-meta.xml');
    if (!fs.existsSync(objectPath)) {
      const sampleObject = `<?xml version="1.0" encoding="UTF-8"?>
<CustomObject xmlns="http://soap.sforce.com/2006/04/metadata">
    <actionOverrides>
        <actionName>Accept</actionName>
        <type>Default</type>
    </actionOverrides>
    <allowInChatterGroups>false</allowInChatterGroups>
    <compactLayoutAssignment>SYSTEM</compactLayoutAssignment>
    <deploymentStatus>Deployed</deploymentStatus>
    <enableActivities>true</enableActivities>
    <enableBulkApi>true</enableBulkApi>
    <enableFeeds>false</enableFeeds>
    <enableHistory>true</enableHistory>
    <enableLicensing>false</enableLicensing>
    <enableReports>true</enableReports>
    <enableSearch>true</enableSearch>
    <enableSharing>true</enableSharing>
    <enableStreamingApi>true</enableStreamingApi>
    <externalSharingModel>Private</externalSharingModel>
    <fields>
        <fullName>Name</fullName>
        <label>Test Object Name</label>
        <required>true</required>
        <trackFeedHistory>false</trackFeedHistory>
        <trackHistory>false</trackHistory>
        <type>Text</type>
        <unique>false</unique>
    </fields>
    <label>Test Object</label>
    <nameField>
        <label>Test Object Name</label>
        <type>Text</type>
    </nameField>
    <pluralLabel>Test Objects</pluralLabel>
    <searchLayouts/>
    <sharingModel>ReadWrite</sharingModel>
    <visibility>Public</visibility>
</CustomObject>`;
      fs.writeFileSync(objectPath, sampleObject);
    }

    // Add more sample files for other metadata types as needed
    // This keeps the initial setup simple while providing working examples
  }

  /**
   * Recursively copies a directory
   */
  private copyDirectoryRecursively(source: string, target: string): void {
    this.ensureDirectoryExists(target);

    const items = fs.readdirSync(source);

    for (const item of items) {
      const sourcePath = path.join(source, item);
      const targetPath = path.join(target, item);

      if (fs.statSync(sourcePath).isDirectory()) {
        this.copyDirectoryRecursively(sourcePath, targetPath);
      } else {
        fs.copyFileSync(sourcePath, targetPath);
      }
    }
  }
}
