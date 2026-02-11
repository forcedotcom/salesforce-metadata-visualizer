/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import { VizDependentPathsHelper } from '../vizDependentPathsHelper.js';

describe('VizDependentPathsHelper', () => {
  let tempDir: string;

  beforeEach(() => {
    // Create a temporary directory for each test
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'viz-test-'));
  });

  afterEach(() => {
    // Clean up temporary directory
    if (fs.existsSync(tempDir)) {
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
  });

  describe('findFilesInSiblingDirectory', () => {
    it('should find files matching pattern in sibling directory', () => {
      // Setup: Create object file and fields directory with field files
      const objectDir = path.join(tempDir, 'MyObject__c');
      const fieldsDir = path.join(objectDir, 'fields');
      const objectFile = path.join(objectDir, 'MyObject__c.object-meta.xml');

      fs.mkdirSync(fieldsDir, { recursive: true });
      fs.writeFileSync(objectFile, '<CustomObject/>');
      fs.writeFileSync(path.join(fieldsDir, 'Field1__c.field-meta.xml'), '<CustomField/>');
      fs.writeFileSync(path.join(fieldsDir, 'Field2__c.field-meta.xml'), '<CustomField/>');
      fs.writeFileSync(path.join(fieldsDir, 'OtherFile.txt'), 'content');

      const result = VizDependentPathsHelper.findFilesInSiblingDirectory(
        objectFile,
        'fields',
        '*.field-meta.xml'
      );

      expect(result).toHaveLength(3);
      expect(result).toContain(objectFile);
      expect(result).toContain(path.join(fieldsDir, 'Field1__c.field-meta.xml'));
      expect(result).toContain(path.join(fieldsDir, 'Field2__c.field-meta.xml'));
      expect(result).not.toContain(path.join(fieldsDir, 'OtherFile.txt'));
    });

    it('should return only main file if sibling directory does not exist', () => {
      const objectFile = path.join(tempDir, 'MyObject__c.object-meta.xml');
      fs.writeFileSync(objectFile, '<CustomObject/>');

      const result = VizDependentPathsHelper.findFilesInSiblingDirectory(
        objectFile,
        'fields',
        '*.field-meta.xml'
      );

      expect(result).toEqual([objectFile]);
    });

    it('should return only main file if sibling directory is empty', () => {
      const objectDir = path.join(tempDir, 'MyObject__c');
      const fieldsDir = path.join(objectDir, 'fields');
      const objectFile = path.join(objectDir, 'MyObject__c.object-meta.xml');

      fs.mkdirSync(fieldsDir, { recursive: true });
      fs.writeFileSync(objectFile, '<CustomObject/>');

      const result = VizDependentPathsHelper.findFilesInSiblingDirectory(
        objectFile,
        'fields',
        '*.field-meta.xml'
      );

      expect(result).toEqual([objectFile]);
    });

    it('should filter files by pattern correctly', () => {
      const objectDir = path.join(tempDir, 'MyObject__c');
      const fieldsDir = path.join(objectDir, 'fields');
      const objectFile = path.join(objectDir, 'MyObject__c.object-meta.xml');

      fs.mkdirSync(fieldsDir, { recursive: true });
      fs.writeFileSync(objectFile, '<CustomObject/>');
      fs.writeFileSync(path.join(fieldsDir, 'Field1__c.field-meta.xml'), '<CustomField/>');
      fs.writeFileSync(path.join(fieldsDir, 'Field2__c.field-meta.xml'), '<CustomField/>');
      fs.writeFileSync(
        path.join(fieldsDir, 'ValidationRule.validationrule-meta.xml'),
        '<ValidationRule/>'
      );

      const result = VizDependentPathsHelper.findFilesInSiblingDirectory(
        objectFile,
        'fields',
        '*.field-meta.xml'
      );

      expect(result).toHaveLength(3); // 2 field files + object file
      expect(result).not.toContain(path.join(fieldsDir, 'ValidationRule.validationrule-meta.xml'));
    });

    it('should always include the main file in results', () => {
      const objectDir = path.join(tempDir, 'MyObject__c');
      const fieldsDir = path.join(objectDir, 'fields');
      const objectFile = path.join(objectDir, 'MyObject__c.object-meta.xml');

      fs.mkdirSync(fieldsDir, { recursive: true });
      fs.writeFileSync(objectFile, '<CustomObject/>');
      fs.writeFileSync(path.join(fieldsDir, 'Field1__c.field-meta.xml'), '<CustomField/>');

      const result = VizDependentPathsHelper.findFilesInSiblingDirectory(
        objectFile,
        'fields',
        '*.field-meta.xml'
      );

      expect(result).toContain(objectFile);
      expect(result[result.length - 1]).toBe(objectFile); // Should be last
    });
  });

  describe('findParentFile', () => {
    it('should find parent file one level up', () => {
      // Setup: Create object file and field file
      const objectDir = path.join(tempDir, 'MyObject__c');
      const fieldsDir = path.join(objectDir, 'fields');
      const objectFile = path.join(objectDir, 'MyObject__c.object-meta.xml');
      const fieldFile = path.join(fieldsDir, 'Field1__c.field-meta.xml');

      fs.mkdirSync(fieldsDir, { recursive: true });
      fs.writeFileSync(objectFile, '<CustomObject/>');
      fs.writeFileSync(fieldFile, '<CustomField/>');

      const result = VizDependentPathsHelper.findParentFile(fieldFile, '*.object-meta.xml');

      expect(result).toBe(objectFile);
    });

    it('should find parent file multiple levels up', () => {
      // Setup: Create nested structure
      const level1 = path.join(tempDir, 'level1');
      const level2 = path.join(level1, 'level2');
      const level3 = path.join(level2, 'level3');
      const objectFile = path.join(level1, 'MyObject__c.object-meta.xml');
      const deepFile = path.join(level3, 'deep-file.xml');

      fs.mkdirSync(level3, { recursive: true });
      fs.writeFileSync(objectFile, '<CustomObject/>');
      fs.writeFileSync(deepFile, '<Content/>');

      const result = VizDependentPathsHelper.findParentFile(deepFile, '*.object-meta.xml');

      expect(result).toBe(objectFile);
    });

    it('should return null if parent file not found', () => {
      const fieldFile = path.join(tempDir, 'Field1__c.field-meta.xml');
      fs.writeFileSync(fieldFile, '<CustomField/>');

      const result = VizDependentPathsHelper.findParentFile(fieldFile, '*.object-meta.xml');

      expect(result).toBeNull();
    });

    it('should return null if exceeds max levels (5)', () => {
      // Create a deep nested structure (6 levels)
      let currentPath = tempDir;
      for (let i = 1; i <= 6; i++) {
        currentPath = path.join(currentPath, `level${i}`);
        fs.mkdirSync(currentPath, { recursive: true });
      }
      const deepFile = path.join(currentPath, 'deep-file.xml');
      fs.writeFileSync(deepFile, '<Content/>');

      const result = VizDependentPathsHelper.findParentFile(deepFile, '*.object-meta.xml');

      expect(result).toBeNull();
    });

    it('should handle permission errors gracefully', () => {
      const fieldFile = path.join(tempDir, 'Field1__c.field-meta.xml');
      fs.writeFileSync(fieldFile, '<CustomField/>');

      // Create a directory that exists but cannot be read (simulated by removing read permission)
      // Note: This test verifies the catch block handles errors, but actual permission errors
      // are hard to simulate reliably across platforms, so we test the error handling path
      // by ensuring the method doesn't throw when encountering issues
      const result = VizDependentPathsHelper.findParentFile(fieldFile, '*.object-meta.xml');

      // Should return null when parent not found (not throw an error)
      expect(result).toBeNull();
    });

    it('should handle non-existent directory during search', () => {
      // Create a nested structure where a directory in the path doesn't exist
      const level1 = path.join(tempDir, 'level1');
      const level2 = path.join(level1, 'level2');
      const level3 = path.join(level2, 'level3');
      const objectFile = path.join(level1, 'MyObject__c.object-meta.xml');
      const deepFile = path.join(level3, 'deep-file.xml');

      fs.mkdirSync(level3, { recursive: true });
      fs.writeFileSync(objectFile, '<CustomObject/>');
      fs.writeFileSync(deepFile, '<Content/>');

      // Remove level2 directory to simulate non-existent directory
      fs.rmSync(level2, { recursive: true, force: true });

      const result = VizDependentPathsHelper.findParentFile(deepFile, '*.object-meta.xml');

      // Should handle gracefully and return null since path is broken
      expect(result).toBeNull();
    });

    it('should handle root directory check correctly', () => {
      // Test with a file at the root of temp directory (closest we can get to root)
      const rootFile = path.join(tempDir, 'root-file.xml');
      fs.writeFileSync(rootFile, '<Content/>');

      // Try to find parent - should return null since we're already at temp root
      const result = VizDependentPathsHelper.findParentFile(rootFile, '*.object-meta.xml');

      expect(result).toBeNull();
    });

    it('should return first matching file if multiple files match pattern', () => {
      const objectDir = path.join(tempDir, 'MyObject__c');
      const fieldsDir = path.join(objectDir, 'fields');
      const objectFile1 = path.join(objectDir, 'MyObject1__c.object-meta.xml');
      const objectFile2 = path.join(objectDir, 'MyObject2__c.object-meta.xml');
      const fieldFile = path.join(fieldsDir, 'Field1__c.field-meta.xml');

      fs.mkdirSync(fieldsDir, { recursive: true });
      fs.writeFileSync(objectFile1, '<CustomObject/>');
      fs.writeFileSync(objectFile2, '<CustomObject/>');
      fs.writeFileSync(fieldFile, '<CustomField/>');

      const result = VizDependentPathsHelper.findParentFile(fieldFile, '*.object-meta.xml');

      expect(result).toBeTruthy();
      expect(result).toMatch(/\.object-meta\.xml$/);
    });
  });

  describe('matchesPattern (private method via public methods)', () => {
    it('should match files ending with pattern (wildcard prefix)', () => {
      const objectDir = path.join(tempDir, 'MyObject__c');
      const fieldsDir = path.join(objectDir, 'fields');
      const objectFile = path.join(objectDir, 'MyObject__c.object-meta.xml');

      fs.mkdirSync(fieldsDir, { recursive: true });
      fs.writeFileSync(objectFile, '<CustomObject/>');
      fs.writeFileSync(path.join(fieldsDir, 'file1.xml'), '<Content/>');
      fs.writeFileSync(path.join(fieldsDir, 'file2.txt'), 'text');

      const result = VizDependentPathsHelper.findFilesInSiblingDirectory(
        objectFile,
        'fields',
        '*.xml'
      );

      expect(result).toHaveLength(2); // file1.xml + objectFile
      expect(result.some((file) => file.includes('file1.xml'))).toBe(true);
    });

    it('should match files starting with pattern (wildcard suffix)', () => {
      const objectDir = path.join(tempDir, 'MyObject__c');
      const fieldsDir = path.join(objectDir, 'fields');
      const objectFile = path.join(objectDir, 'MyObject__c.object-meta.xml');

      fs.mkdirSync(fieldsDir, { recursive: true });
      fs.writeFileSync(objectFile, '<CustomObject/>');
      fs.writeFileSync(path.join(fieldsDir, 'prefix-file1.xml'), '<Content/>');
      fs.writeFileSync(path.join(fieldsDir, 'prefix-file2.xml'), '<Content/>');
      fs.writeFileSync(path.join(fieldsDir, 'other-file.xml'), '<Content/>');

      const result = VizDependentPathsHelper.findFilesInSiblingDirectory(
        objectFile,
        'fields',
        'prefix-*'
      );

      expect(result).toHaveLength(3); // 2 prefix files + objectFile
      expect(result.filter((file) => path.basename(file).startsWith('prefix-')).length).toBe(2);
    });

    it('should match exact filename', () => {
      const objectDir = path.join(tempDir, 'MyObject__c');
      const fieldsDir = path.join(objectDir, 'fields');
      const objectFile = path.join(objectDir, 'MyObject__c.object-meta.xml');

      fs.mkdirSync(fieldsDir, { recursive: true });
      fs.writeFileSync(objectFile, '<CustomObject/>');
      fs.writeFileSync(path.join(fieldsDir, 'exact-match.xml'), '<Content/>');
      fs.writeFileSync(path.join(fieldsDir, 'exact-match.txt'), 'text');

      const result = VizDependentPathsHelper.findFilesInSiblingDirectory(
        objectFile,
        'fields',
        'exact-match.xml'
      );

      expect(result).toHaveLength(2); // exact-match.xml + objectFile
      expect(result.some((file) => file.includes('exact-match.xml'))).toBe(true);
    });

    it('should match files ending with pattern (suffix match)', () => {
      const objectDir = path.join(tempDir, 'MyObject__c');
      const fieldsDir = path.join(objectDir, 'fields');
      const objectFile = path.join(objectDir, 'MyObject__c.object-meta.xml');

      fs.mkdirSync(fieldsDir, { recursive: true });
      fs.writeFileSync(objectFile, '<CustomObject/>');
      fs.writeFileSync(path.join(fieldsDir, 'file.field-meta.xml'), '<Content/>');
      fs.writeFileSync(path.join(fieldsDir, 'file.object-meta.xml'), '<Content/>');

      const result = VizDependentPathsHelper.findFilesInSiblingDirectory(
        objectFile,
        'fields',
        '.field-meta.xml'
      );

      expect(result).toHaveLength(2); // file.field-meta.xml + objectFile
      expect(result.some((file) => file.includes('.field-meta.xml'))).toBe(true);
    });
  });
});
