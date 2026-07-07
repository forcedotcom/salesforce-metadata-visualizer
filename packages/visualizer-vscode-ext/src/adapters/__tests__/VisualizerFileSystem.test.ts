/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import { VisualizerFileSystem } from '../VisualizerFileSystem';
import * as path from 'path';

// Mock VS Code module
jest.mock('vscode', () => ({
  Uri: {
    file: jest.fn((filePath: string) => ({
      fsPath: path.normalize(filePath),
      path: filePath,
    })),
    joinPath: jest.fn((base: any, ...segments: string[]) => ({
      fsPath: path.join(base.fsPath, ...segments),
      path: path.join(base.fsPath, ...segments),
    })),
  },
}));

describe('VisualizerFileSystem', () => {
  let fileSystem: VisualizerFileSystem;

  beforeEach(() => {
    fileSystem = new VisualizerFileSystem();
  });

  describe('separator', () => {
    it('should return platform-specific path separator', () => {
      expect(fileSystem.separator).toBe(path.sep);
    });
  });

  describe('basename', () => {
    it('should return the last portion of a path', () => {
      expect(fileSystem.basename('/path/to/file.txt')).toBe('file.txt');
      expect(fileSystem.basename('/path/to/directory')).toBe('directory');
    });

    it('should return the last portion of a path without extension when ext is provided', () => {
      expect(fileSystem.basename('/path/to/file.txt', '.txt')).toBe('file');
      expect(fileSystem.basename('/path/to/file.object-meta.xml', '.object-meta.xml')).toBe('file');
    });

    it('should handle relative paths', () => {
      expect(fileSystem.basename('file.txt')).toBe('file.txt');
      expect(fileSystem.basename('./path/to/file.txt')).toBe('file.txt');
    });

    it('should handle paths with no separators', () => {
      expect(fileSystem.basename('file.txt')).toBe('file.txt');
    });
  });

  describe('dirname', () => {
    it('should return the directory name of a path', () => {
      expect(fileSystem.dirname('/path/to/file.txt')).toBe(path.dirname('/path/to/file.txt'));
      expect(fileSystem.dirname('/path/to/directory')).toBe(path.dirname('/path/to/directory'));
    });

    it('should handle relative paths', () => {
      const result = fileSystem.dirname('./path/to/file.txt');
      expect(result).toBe(path.dirname('./path/to/file.txt'));
    });

    it('should handle root paths', () => {
      if (process.platform === 'win32') {
        expect(fileSystem.dirname('C:\\')).toBe('C:\\');
      } else {
        expect(fileSystem.dirname('/')).toBe('/');
      }
    });
  });

  describe('join', () => {
    it('should join path segments', () => {
      expect(fileSystem.join('path', 'to', 'file.txt')).toBe(path.join('path', 'to', 'file.txt'));
      expect(fileSystem.join('/path', 'to', 'file.txt')).toBe(path.join('/path', 'to', 'file.txt'));
    });

    it('should handle empty segments', () => {
      expect(fileSystem.join('path', '', 'file.txt')).toBe(path.join('path', '', 'file.txt'));
    });

    it('should handle absolute paths', () => {
      const result = fileSystem.join('/absolute', 'path', 'to', 'file.txt');
      // The result should be an absolute path
      expect(fileSystem.isAbsolute(result)).toBe(true);
      // Should contain all segments
      expect(result).toContain('absolute');
      expect(result).toContain('path');
      expect(result).toContain('to');
      expect(result).toContain('file.txt');
    });

    it('should handle relative paths', () => {
      expect(fileSystem.join('relative', 'path', 'to', 'file.txt')).toBe(
        path.join('relative', 'path', 'to', 'file.txt')
      );
    });

    it('should return dot for empty segments array', () => {
      expect(fileSystem.join()).toBe('.');
    });

    it('should handle single segment', () => {
      expect(fileSystem.join('/path')).toBe(path.join('/path'));
    });
  });

  describe('extname', () => {
    it('should return the extension of a path', () => {
      expect(fileSystem.extname('/path/to/file.txt')).toBe('.txt');
      expect(fileSystem.extname('/path/to/file.object-meta.xml')).toBe('.xml');
    });

    it('should return empty string for paths with no extension', () => {
      expect(fileSystem.extname('/path/to/file')).toBe('');
      expect(fileSystem.extname('/path/to/directory/')).toBe('');
    });

    it('should handle multiple dots in filename', () => {
      expect(fileSystem.extname('file.backup.txt')).toBe('.txt');
      expect(fileSystem.extname('archive.tar.gz')).toBe('.gz');
    });

    it('should handle hidden files', () => {
      expect(fileSystem.extname('.gitignore')).toBe('');
      expect(fileSystem.extname('.config.json')).toBe('.json');
    });
  });

  describe('parse', () => {
    it('should parse a path into components', () => {
      const result = fileSystem.parse('/path/to/file.txt');
      expect(result.root).toBe('/');
      expect(result.dir).toBe('/path/to');
      expect(result.base).toBe('file.txt');
      expect(result.ext).toBe('.txt');
      expect(result.name).toBe('file');
    });

    it('should parse relative paths', () => {
      const result = fileSystem.parse('path/to/file.txt');
      expect(result.root).toBe('');
      expect(result.dir).toBe('path/to');
      expect(result.base).toBe('file.txt');
      expect(result.ext).toBe('.txt');
      expect(result.name).toBe('file');
    });

    it('should parse paths with no extension', () => {
      const result = fileSystem.parse('/path/to/file');
      expect(result.ext).toBe('');
      expect(result.name).toBe('file');
    });

    it('should parse Windows-style paths on Windows', () => {
      if (process.platform === 'win32') {
        const result = fileSystem.parse('C:\\path\\to\\file.txt');
        expect(result.root).toBe('C:\\');
        expect(result.base).toBe('file.txt');
        expect(result.ext).toBe('.txt');
        expect(result.name).toBe('file');
      }
    });
  });

  describe('relative', () => {
    it('should compute relative path from one path to another', () => {
      const from = '/data/orandea/test/aaa';
      const to = '/data/orandea/impl/bbb';
      expect(fileSystem.relative(from, to)).toBe(path.relative(from, to));
    });

    it('should handle same paths', () => {
      const p = '/path/to/file.txt';
      expect(fileSystem.relative(p, p)).toBe(path.relative(p, p));
    });

    it('should handle relative paths', () => {
      expect(fileSystem.relative('path/to/a', 'path/to/b')).toBe(
        path.relative('path/to/a', 'path/to/b')
      );
    });
  });

  describe('resolve', () => {
    it('should resolve path segments into an absolute path', () => {
      const result = fileSystem.resolve('path', 'to', 'file.txt');
      expect(fileSystem.isAbsolute(result)).toBe(true);
      expect(result).toBe(path.resolve('path', 'to', 'file.txt'));
    });

    it('should handle absolute path segments', () => {
      if (process.platform === 'win32') {
        expect(fileSystem.resolve('C:\\path', 'to', 'file.txt')).toBe(
          path.resolve('C:\\path', 'to', 'file.txt')
        );
      } else {
        expect(fileSystem.resolve('/path', 'to', 'file.txt')).toBe(
          path.resolve('/path', 'to', 'file.txt')
        );
      }
    });

    it('should handle empty segments', () => {
      const result = fileSystem.resolve();
      expect(fileSystem.isAbsolute(result)).toBe(true);
      expect(result).toBe(path.resolve());
    });

    it('should resolve relative to current working directory', () => {
      const result = fileSystem.resolve('file.txt');
      expect(fileSystem.isAbsolute(result)).toBe(true);
      expect(result).toBe(path.resolve('file.txt'));
    });
  });

  describe('isAbsolute', () => {
    it('should return true for absolute paths', () => {
      if (process.platform === 'win32') {
        expect(fileSystem.isAbsolute('C:\\path\\to\\file.txt')).toBe(true);
        expect(fileSystem.isAbsolute('\\\\server\\share\\file.txt')).toBe(true);
      } else {
        expect(fileSystem.isAbsolute('/path/to/file.txt')).toBe(true);
        expect(fileSystem.isAbsolute('/')).toBe(true);
      }
    });

    it('should return false for relative paths', () => {
      expect(fileSystem.isAbsolute('path/to/file.txt')).toBe(false);
      expect(fileSystem.isAbsolute('./path/to/file.txt')).toBe(false);
      expect(fileSystem.isAbsolute('../path/to/file.txt')).toBe(false);
      expect(fileSystem.isAbsolute('file.txt')).toBe(false);
    });
  });

  describe('normalizePath', () => {
    it('should normalize path', () => {
      expect(fileSystem.normalizePath('/path/to/../file.txt')).toBe(
        path.normalize('/path/to/../file.txt')
      );
      expect(fileSystem.normalizePath('/path//to/file.txt')).toBe(
        path.normalize('/path//to/file.txt')
      );
    });

    it('should handle Windows-style paths on Windows', () => {
      if (process.platform === 'win32') {
        expect(fileSystem.normalizePath('C:\\path\\to\\..\\file.txt')).toBe(
          path.normalize('C:\\path\\to\\..\\file.txt')
        );
      }
    });

    it('should handle relative paths', () => {
      expect(fileSystem.normalizePath('./path/to/file.txt')).toBe(
        path.normalize('./path/to/file.txt')
      );
    });
  });

  describe('integration tests', () => {
    it('should work together to manipulate paths', () => {
      // Create a path
      const fullPath = fileSystem.join('/project', 'src', 'components', 'MyComponent.tsx');

      // Get directory
      const dir = fileSystem.dirname(fullPath);
      expect(dir).toContain('components');

      // Get basename
      const base = fileSystem.basename(fullPath);
      expect(base).toBe('MyComponent.tsx');

      // Get extension
      const ext = fileSystem.extname(fullPath);
      expect(ext).toBe('.tsx');

      // Get basename without extension
      const name = fileSystem.basename(fullPath, ext);
      expect(name).toBe('MyComponent');

      // Parse the path
      const parsed = fileSystem.parse(fullPath);
      expect(parsed.name).toBe('MyComponent');
      expect(parsed.ext).toBe('.tsx');
      expect(parsed.base).toBe('MyComponent.tsx');
    });

    it('should handle Salesforce metadata file paths', () => {
      // Object file path
      const objectPath = fileSystem.join(
        '/project',
        'force-app',
        'main',
        'default',
        'objects',
        'Account',
        'Account.object-meta.xml'
      );

      expect(fileSystem.basename(objectPath)).toBe('Account.object-meta.xml');
      expect(fileSystem.basename(objectPath, '.object-meta.xml')).toBe('Account');
      expect(fileSystem.extname(objectPath)).toBe('.xml');

      // Field file path
      const fieldPath = fileSystem.join(
        fileSystem.dirname(objectPath),
        'fields',
        'CustomField__c.field-meta.xml'
      );

      expect(fileSystem.basename(fieldPath)).toBe('CustomField__c.field-meta.xml');
      expect(fileSystem.dirname(fieldPath)).toContain('fields');
    });
  });
});
