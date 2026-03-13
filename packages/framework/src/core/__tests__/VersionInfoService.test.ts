/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import { VersionInfoService } from '../VersionInfoService.js';
import type { IFileSystem, Result } from '@salesforce/metadata-core-sdk';
import * as path from 'path';

describe('VersionInfoService', () => {
  let mockFileSystem: jest.Mocked<IFileSystem>;
  let service: VersionInfoService;

  beforeEach(() => {
    // Create mock file system
    mockFileSystem = {
      readFile: jest.fn(),
      writeFile: jest.fn(),
      exists: jest.fn(),
      getMetadata: jest.fn(),
      readDirectory: jest.fn(),
      findFiles: jest.fn(),
      getWorkspaceRoot: jest.fn(),
      normalizePath: jest.fn((p: string) => p),
      separator: '/',
      basename: jest.fn((p: string, ext?: string) => {
        const base = p.split('/').pop() || '';
        return ext ? base.replace(ext, '') : base;
      }),
      dirname: jest.fn((p: string) => p.split('/').slice(0, -1).join('/') || '/'),
      join: jest.fn((...segments: string[]) => segments.join('/')),
      extname: jest.fn((p: string) => {
        const parts = p.split('.');
        return parts.length > 1 ? `.${parts[parts.length - 1]}` : '';
      }),
      parse: jest.fn((p: string) => ({
        root: p.startsWith('/') ? '/' : '',
        dir: p.split('/').slice(0, -1).join('/') || '/',
        base: p.split('/').pop() || '',
        ext: p.includes('.') ? `.${p.split('.').pop()}` : '',
        name: p.split('/').pop()?.split('.')[0] || '',
      })),
      relative: jest.fn((from: string, to: string) => to),
      resolve: jest.fn((...segments: string[]) => segments.join('/')),
      isAbsolute: jest.fn((p: string) => p.startsWith('/')),
    } as jest.Mocked<IFileSystem>;

    service = new VersionInfoService(mockFileSystem);

    // Clear static caches before each test
    (VersionInfoService as any).projectRootCache.clear();
    (VersionInfoService as any).sourceApiVersionCache.clear();
    (VersionInfoService as any).packageVersionCache.clear();
  });

  describe('collectVersionInfo', () => {
    it('should collect both package.xml and sfdx-project.json versions', async () => {
      const filePath = '/project/force-app/main/default/objects/Account/Account.object-meta.xml';
      const projectRoot = '/project';

      // Mock project root lookup
      mockFileSystem.exists.mockImplementation((p: string) => {
        if (p === path.join(projectRoot, 'sfdx-project.json')) {
          return Promise.resolve(true);
        }
        return Promise.resolve(false);
      });

      // Mock sfdx-project.json read
      mockFileSystem.readFile.mockImplementation((p: string) => {
        if (p === path.join(projectRoot, 'sfdx-project.json')) {
          return Promise.resolve({
            success: true,
            data: JSON.stringify({ sourceApiVersion: '58.0' }),
          } as Result<string>);
        }
        return Promise.resolve({
          success: false,
          error: new Error('File not found'),
        } as Result<string>);
      });

      // Mock package.xml read
      mockFileSystem.exists.mockImplementation((p: string) => {
        if (p === path.join(projectRoot, 'sfdx-project.json')) {
          return Promise.resolve(true);
        }
        if (p === path.join(projectRoot, 'manifest', 'package.xml')) {
          return Promise.resolve(true);
        }
        return Promise.resolve(false);
      });

      mockFileSystem.readFile.mockImplementation((p: string) => {
        if (p === path.join(projectRoot, 'sfdx-project.json')) {
          return Promise.resolve({
            success: true,
            data: JSON.stringify({ sourceApiVersion: '58.0' }),
          } as Result<string>);
        }
        if (p === path.join(projectRoot, 'manifest', 'package.xml')) {
          return Promise.resolve({
            success: true,
            data: '<?xml version="1.0"?><Package xmlns="http://soap.sforce.com/2006/04/metadata"><version>59.0</version></Package>',
          } as Result<string>);
        }
        return Promise.resolve({
          success: false,
          error: new Error('File not found'),
        } as Result<string>);
      });

      const result = await service.collectVersionInfo(filePath);

      expect(result.packageVersion).toBe('59.0');
      expect(result.sourceApiVersion).toBe('58.0');
    });

    it('should return empty object when no versions found', async () => {
      const filePath = '/project/force-app/main/default/objects/Account/Account.object-meta.xml';

      // Mock no project root found
      mockFileSystem.exists.mockResolvedValue(false);

      const result = await service.collectVersionInfo(filePath);

      expect(result.packageVersion).toBeUndefined();
      expect(result.sourceApiVersion).toBeUndefined();
    });

    it('should return only packageVersion when sourceApiVersion not found', async () => {
      const filePath = '/project/force-app/main/default/objects/Account/Account.object-meta.xml';
      const projectRoot = '/project';

      // Mock project root lookup
      mockFileSystem.exists.mockImplementation((p: string) => {
        if (p === path.join(projectRoot, 'sfdx-project.json')) {
          return Promise.resolve(true);
        }
        if (p === path.join(projectRoot, 'manifest', 'package.xml')) {
          return Promise.resolve(true);
        }
        return Promise.resolve(false);
      });

      // Mock sfdx-project.json without sourceApiVersion
      mockFileSystem.readFile.mockImplementation((p: string) => {
        if (p === path.join(projectRoot, 'sfdx-project.json')) {
          return Promise.resolve({
            success: true,
            data: JSON.stringify({}),
          } as Result<string>);
        }
        if (p === path.join(projectRoot, 'manifest', 'package.xml')) {
          return Promise.resolve({
            success: true,
            data: '<?xml version="1.0"?><Package xmlns="http://soap.sforce.com/2006/04/metadata"><version>59.0</version></Package>',
          } as Result<string>);
        }
        return Promise.resolve({
          success: false,
          error: new Error('File not found'),
        } as Result<string>);
      });

      const result = await service.collectVersionInfo(filePath);

      expect(result.packageVersion).toBe('59.0');
      expect(result.sourceApiVersion).toBeUndefined();
    });

    it('should return only sourceApiVersion when package.xml not found', async () => {
      const filePath = '/project/force-app/main/default/objects/Account/Account.object-meta.xml';
      const projectRoot = '/project';

      // Mock project root lookup
      mockFileSystem.exists.mockImplementation((p: string) => {
        if (p === path.join(projectRoot, 'sfdx-project.json')) {
          return Promise.resolve(true);
        }
        return Promise.resolve(false);
      });

      // Mock sfdx-project.json read
      mockFileSystem.readFile.mockImplementation((p: string) => {
        if (p === path.join(projectRoot, 'sfdx-project.json')) {
          return Promise.resolve({
            success: true,
            data: JSON.stringify({ sourceApiVersion: '58.0' }),
          } as Result<string>);
        }
        return Promise.resolve({
          success: false,
          error: new Error('File not found'),
        } as Result<string>);
      });

      const result = await service.collectVersionInfo(filePath);

      expect(result.packageVersion).toBeUndefined();
      expect(result.sourceApiVersion).toBe('58.0');
    });
  });

  describe('findProjectRoot', () => {
    it('should find project root by walking up directory tree', async () => {
      const filePath = '/project/force-app/main/default/objects/Account/Account.object-meta.xml';
      const projectRoot = '/project';

      mockFileSystem.exists.mockImplementation((p: string) => {
        if (p === path.join(projectRoot, 'sfdx-project.json')) {
          return Promise.resolve(true);
        }
        return Promise.resolve(false);
      });

      const result = await (service as any).findProjectRoot(filePath);

      expect(result).toBe(projectRoot);
    });

    it('should return undefined when project root not found', async () => {
      const filePath = '/some/path/file.xml';

      mockFileSystem.exists.mockResolvedValue(false);

      const result = await (service as any).findProjectRoot(filePath);

      expect(result).toBeUndefined();
    });

    it('should cache project root lookup results', async () => {
      const filePath = '/project/force-app/main/default/objects/Account/Account.object-meta.xml';
      const projectRoot = '/project';

      mockFileSystem.exists.mockImplementation((p: string) => {
        if (p === path.join(projectRoot, 'sfdx-project.json')) {
          return Promise.resolve(true);
        }
        return Promise.resolve(false);
      });

      // First call
      const result1 = await (service as any).findProjectRoot(filePath);
      expect(result1).toBe(projectRoot);

      // Second call should use cache (exists should not be called again)
      mockFileSystem.exists.mockClear();
      const result2 = await (service as any).findProjectRoot(filePath);
      expect(result2).toBe(projectRoot);
      expect(mockFileSystem.exists).not.toHaveBeenCalled();
    });
  });

  describe('readSourceApiVersion', () => {
    it('should read sourceApiVersion from sfdx-project.json', async () => {
      const projectRoot = '/project';
      const sfdxProjectPath = path.join(projectRoot, 'sfdx-project.json');

      mockFileSystem.readFile.mockResolvedValue({
        success: true,
        data: JSON.stringify({ sourceApiVersion: '58.0' }),
      } as Result<string>);

      const result = await (service as any).readSourceApiVersion(projectRoot);

      expect(result).toBe('58.0');
      expect(mockFileSystem.readFile).toHaveBeenCalledWith(sfdxProjectPath);
    });

    it('should return undefined when file does not exist', async () => {
      const projectRoot = '/project';

      mockFileSystem.readFile.mockResolvedValue({
        success: false,
        error: new Error('File not found'),
      } as Result<string>);

      const result = await (service as any).readSourceApiVersion(projectRoot);

      expect(result).toBeUndefined();
    });

    it('should return undefined when sourceApiVersion is missing', async () => {
      const projectRoot = '/project';

      mockFileSystem.readFile.mockResolvedValue({
        success: true,
        data: JSON.stringify({}),
      } as Result<string>);

      const result = await (service as any).readSourceApiVersion(projectRoot);

      expect(result).toBeUndefined();
    });

    it('should return undefined when JSON is invalid', async () => {
      const projectRoot = '/project';

      mockFileSystem.readFile.mockResolvedValue({
        success: true,
        data: 'invalid json {',
      } as Result<string>);

      const result = await (service as any).readSourceApiVersion(projectRoot);

      expect(result).toBeUndefined();
    });

    it('should cache sourceApiVersion lookup results', async () => {
      const projectRoot = '/project';

      mockFileSystem.readFile.mockResolvedValue({
        success: true,
        data: JSON.stringify({ sourceApiVersion: '58.0' }),
      } as Result<string>);

      // First call
      const result1 = await (service as any).readSourceApiVersion(projectRoot);
      expect(result1).toBe('58.0');

      // Second call should use cache
      mockFileSystem.readFile.mockClear();
      const result2 = await (service as any).readSourceApiVersion(projectRoot);
      expect(result2).toBe('58.0');
      expect(mockFileSystem.readFile).not.toHaveBeenCalled();
    });

    it('should cache undefined when file does not exist', async () => {
      const projectRoot = '/project';

      mockFileSystem.readFile.mockResolvedValue({
        success: false,
        error: new Error('File not found'),
      } as Result<string>);

      // First call
      const result1 = await (service as any).readSourceApiVersion(projectRoot);
      expect(result1).toBeUndefined();

      // Second call should use cache
      mockFileSystem.readFile.mockClear();
      const result2 = await (service as any).readSourceApiVersion(projectRoot);
      expect(result2).toBeUndefined();
      expect(mockFileSystem.readFile).not.toHaveBeenCalled();
    });
  });

  describe('findPackageXmlVersion', () => {
    it('should find version from manifest/package.xml', async () => {
      const filePath = '/project/force-app/main/default/objects/Account/Account.object-meta.xml';
      const projectRoot = '/project';
      const manifestPath = path.join(projectRoot, 'manifest', 'package.xml');

      mockFileSystem.exists.mockImplementation((p: string) => {
        if (p === manifestPath) {
          return Promise.resolve(true);
        }
        return Promise.resolve(false);
      });

      mockFileSystem.readFile.mockResolvedValue({
        success: true,
        data: '<?xml version="1.0"?><Package xmlns="http://soap.sforce.com/2006/04/metadata"><version>59.0</version></Package>',
      } as Result<string>);

      const result = await (service as any).findPackageXmlVersion(filePath, projectRoot);

      expect(result).toBe('59.0');
      expect(mockFileSystem.exists).toHaveBeenCalledWith(manifestPath);
    });

    it('should find version from project root package.xml', async () => {
      const filePath = '/project/force-app/main/default/objects/Account/Account.object-meta.xml';
      const projectRoot = '/project';
      const rootPath = path.join(projectRoot, 'package.xml');

      mockFileSystem.exists.mockImplementation((p: string) => {
        if (p === path.join(projectRoot, 'manifest', 'package.xml')) {
          return Promise.resolve(false);
        }
        if (p === rootPath) {
          return Promise.resolve(true);
        }
        return Promise.resolve(false);
      });

      mockFileSystem.readFile.mockResolvedValue({
        success: true,
        data: '<?xml version="1.0"?><Package xmlns="http://soap.sforce.com/2006/04/metadata"><version>60.0</version></Package>',
      } as Result<string>);

      const result = await (service as any).findPackageXmlVersion(filePath, projectRoot);

      expect(result).toBe('60.0');
    });

    it('should find version from parent directory package.xml', async () => {
      const filePath = '/project/force-app/main/default/objects/Account/Account.object-meta.xml';
      const projectRoot = '/project';
      const parentPath = path.join('/project/force-app/main/default', 'package.xml');

      mockFileSystem.exists.mockImplementation((p: string) => {
        if (p === path.join(projectRoot, 'manifest', 'package.xml')) {
          return Promise.resolve(false);
        }
        if (p === path.join(projectRoot, 'package.xml')) {
          return Promise.resolve(false);
        }
        if (p === parentPath) {
          return Promise.resolve(true);
        }
        return Promise.resolve(false);
      });

      mockFileSystem.readFile.mockResolvedValue({
        success: true,
        data: '<?xml version="1.0"?><Package xmlns="http://soap.sforce.com/2006/04/metadata"><version>61.0</version></Package>',
      } as Result<string>);

      const result = await (service as any).findPackageXmlVersion(filePath, projectRoot);

      expect(result).toBe('61.0');
    });

    it('should return undefined when no package.xml found', async () => {
      const filePath = '/project/force-app/main/default/objects/Account/Account.object-meta.xml';
      const projectRoot = '/project';

      mockFileSystem.exists.mockResolvedValue(false);

      const result = await (service as any).findPackageXmlVersion(filePath, projectRoot);

      expect(result).toBeUndefined();
    });

    it('should return undefined when project root is undefined', async () => {
      const filePath = '/project/force-app/main/default/objects/Account/Account.object-meta.xml';

      const result = await (service as any).findPackageXmlVersion(filePath, undefined);

      expect(result).toBeUndefined();
      expect(mockFileSystem.exists).not.toHaveBeenCalled();
    });

    it('should cache package.xml version lookup results', async () => {
      const filePath = '/project/force-app/main/default/objects/Account/Account.object-meta.xml';
      const projectRoot = '/project';
      const manifestPath = path.join(projectRoot, 'manifest', 'package.xml');

      mockFileSystem.exists.mockImplementation((p: string) => {
        if (p === manifestPath) {
          return Promise.resolve(true);
        }
        return Promise.resolve(false);
      });

      mockFileSystem.readFile.mockResolvedValue({
        success: true,
        data: '<?xml version="1.0"?><Package xmlns="http://soap.sforce.com/2006/04/metadata"><version>59.0</version></Package>',
      } as Result<string>);

      // First call
      const result1 = await (service as any).findPackageXmlVersion(filePath, projectRoot);
      expect(result1).toBe('59.0');

      // Second call should use cache
      mockFileSystem.exists.mockClear();
      mockFileSystem.readFile.mockClear();
      const result2 = await (service as any).findPackageXmlVersion(filePath, projectRoot);
      expect(result2).toBe('59.0');
      expect(mockFileSystem.exists).not.toHaveBeenCalled();
      expect(mockFileSystem.readFile).not.toHaveBeenCalled();
    });
  });

  describe('readPackageVersion', () => {
    it('should extract version from package.xml', async () => {
      const packageXmlPath = '/project/manifest/package.xml';
      const packageXmlContent =
        '<?xml version="1.0"?><Package xmlns="http://soap.sforce.com/2006/04/metadata"><version>59.0</version></Package>';

      mockFileSystem.readFile.mockResolvedValue({
        success: true,
        data: packageXmlContent,
      } as Result<string>);

      const result = await (service as any).readPackageVersion(packageXmlPath);

      expect(result).toBe('59.0');
      expect(mockFileSystem.readFile).toHaveBeenCalledWith(packageXmlPath);
    });

    it('should return undefined when file does not exist', async () => {
      const packageXmlPath = '/project/manifest/package.xml';

      mockFileSystem.readFile.mockResolvedValue({
        success: false,
        error: new Error('File not found'),
      } as Result<string>);

      const result = await (service as any).readPackageVersion(packageXmlPath);

      expect(result).toBeUndefined();
    });

    it('should return undefined when version tag is missing', async () => {
      const packageXmlPath = '/project/manifest/package.xml';
      const packageXmlContent =
        '<?xml version="1.0"?><Package xmlns="http://soap.sforce.com/2006/04/metadata"></Package>';

      mockFileSystem.readFile.mockResolvedValue({
        success: true,
        data: packageXmlContent,
      } as Result<string>);

      const result = await (service as any).readPackageVersion(packageXmlPath);

      expect(result).toBeUndefined();
    });

    it('should handle version with different formats', async () => {
      const packageXmlPath = '/project/manifest/package.xml';
      const packageXmlContent =
        '<?xml version="1.0"?><Package xmlns="http://soap.sforce.com/2006/04/metadata"><version>58.0</version></Package>';

      mockFileSystem.readFile.mockResolvedValue({
        success: true,
        data: packageXmlContent,
      } as Result<string>);

      const result = await (service as any).readPackageVersion(packageXmlPath);

      expect(result).toBe('58.0');
    });

    it('should extract first version if multiple version tags exist', async () => {
      const packageXmlPath = '/project/manifest/package.xml';
      const packageXmlContent =
        '<?xml version="1.0"?><Package xmlns="http://soap.sforce.com/2006/04/metadata"><version>59.0</version><version>60.0</version></Package>';

      mockFileSystem.readFile.mockResolvedValue({
        success: true,
        data: packageXmlContent,
      } as Result<string>);

      const result = await (service as any).readPackageVersion(packageXmlPath);

      expect(result).toBe('59.0');
    });
  });

  describe('caching behavior', () => {
    it('should cache results across multiple service instances', async () => {
      const filePath = '/project/force-app/main/default/objects/Account/Account.object-meta.xml';
      const projectRoot = '/project';

      mockFileSystem.exists.mockImplementation((p: string) => {
        if (p === path.join(projectRoot, 'sfdx-project.json')) {
          return Promise.resolve(true);
        }
        return Promise.resolve(false);
      });

      mockFileSystem.readFile.mockResolvedValue({
        success: true,
        data: JSON.stringify({ sourceApiVersion: '58.0' }),
      } as Result<string>);

      // First service instance
      const service1 = new VersionInfoService(mockFileSystem);
      const result1 = await service1.collectVersionInfo(filePath);

      // Second service instance should use cache
      mockFileSystem.exists.mockClear();
      mockFileSystem.readFile.mockClear();
      const service2 = new VersionInfoService(mockFileSystem);
      const result2 = await service2.collectVersionInfo(filePath);

      expect(result1.sourceApiVersion).toBe('58.0');
      expect(result2.sourceApiVersion).toBe('58.0');
      // Should not call file system again due to cache
      expect(mockFileSystem.exists).not.toHaveBeenCalled();
      expect(mockFileSystem.readFile).not.toHaveBeenCalled();
    });
  });
});
