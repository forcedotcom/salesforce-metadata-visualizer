/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import type {
  IPlatformContext,
  IVisualizationPlugin,
  IMetadataParser,
  MetadataPluginInfo,
  VersionInfo,
} from '@salesforce/metadata-core-sdk';
import { PluginManager } from '../PluginManager.js';
import * as fs from 'fs';
import * as path from 'path';

// Mock dependencies before imports
jest.mock('../HtmlVizGenerator.js', () => ({
  HtmlVizGenerator: {
    generate: jest.fn(),
  },
}));
jest.mock('fs', () => ({
  ...jest.requireActual('fs'),
  existsSync: jest.fn(),
}));
// Don't mock fs - use jest.spyOn instead

import { VisualizationEngine } from '../VisualizationEngine.js';
import { VersionInfoService } from '../VersionInfoService.js';
import { HtmlVizGenerator } from '../HtmlVizGenerator.js';

// Don't spy here - will be done in beforeEach

describe('VisualizationEngine', () => {
  let mockContext: jest.Mocked<IPlatformContext>;
  let mockLogger: any;
  let mockFileSystem: any;
  let mockPluginManager: jest.Mocked<PluginManager>;
  let engine: VisualizationEngine;

  // Helper to create mock plugin
  const createMockPlugin = (
    id: string,
    name: string,
    filePatterns: string[],
    parser?: Partial<IMetadataParser<any>>
  ): IVisualizationPlugin => {
    const metadata: MetadataPluginInfo = {
      id,
      name,
      author: 'Test Author',
      filePatterns,
    };

    const mockParser: IMetadataParser<any> = {
      parse: jest.fn().mockResolvedValue({ test: 'data' }),
      ...parser,
    };

    return {
      getMetadataPluginInfo: jest.fn().mockReturnValue(metadata),
      parser: mockParser,
      canHandle: jest.fn().mockReturnValue(true),
      initialize: jest.fn().mockResolvedValue(undefined),
      metadata,
    } as any;
  };

  beforeEach(() => {
    // Create mock logger
    mockLogger = {
      info: jest.fn(),
      warn: jest.fn(),
      error: jest.fn(),
      success: jest.fn(),
      debug: jest.fn(),
      createChild: jest.fn().mockReturnThis(),
    };

    // Create mock file system
    mockFileSystem = {
      readFile: jest.fn(),
      writeFile: jest.fn(),
      exists: jest.fn(),
      getMetadata: jest.fn(),
      findFiles: jest.fn(),
      getWorkspaceRoot: jest.fn(),
      normalizePath: jest.fn((p: string) => p),
    };

    // Create mock telemetry span
    const mockSpan = {
      setAttribute: jest.fn(),
      recordError: jest.fn(),
      end: jest.fn(),
    };

    // Create mock telemetry
    const mockTelemetry: any = {
      sendEvent: jest.fn(),
      sendException: jest.fn(),
      createChild: jest.fn().mockReturnThis(),
      startSpan: jest.fn().mockReturnValue(mockSpan),
      withSpan: jest.fn().mockImplementation(async (_name: string, fn: any) => fn(mockSpan)),
      isTelemetryEnabled: jest.fn().mockReturnValue(true),
      dispose: jest.fn().mockResolvedValue(undefined),
    };

    // Create mock platform context
    mockContext = {
      fileSystem: mockFileSystem,
      logger: mockLogger,
      telemetry: mockTelemetry,
      reactBuildsBasePath: '/test/react-builds',
    } as any;

    // Create mock plugin manager
    mockPluginManager = {
      findVisualizerPluginForFile: jest.fn(),
      isSupportedFileForVisualization: jest.fn(),
      getSupportedFilePatterns: jest.fn(),
    } as any;

    // Mock VersionInfoService.collectVersionInfo
    (VersionInfoService.prototype.collectVersionInfo as jest.Mock) = jest.fn().mockResolvedValue({
      packageVersion: '61.0',
      sourceApiVersion: '61.0',
    });

    // Mock fs.existsSync - reset to default true
    (fs.existsSync as jest.Mock).mockReturnValue(true);

    // Mock HtmlVizGenerator.generate
    (HtmlVizGenerator.generate as jest.Mock) = jest.fn().mockReturnValue('<html>Test HTML</html>');

    engine = new VisualizationEngine(mockContext, mockPluginManager);

    // Clear all mocks
    jest.clearAllMocks();
  });

  describe('constructor', () => {
    it('should initialize with platform context and plugin manager', () => {
      // Clear previous calls from beforeEach
      jest.clearAllMocks();

      // Create a new engine to test constructor
      const newEngine = new VisualizationEngine(mockContext, mockPluginManager);
      expect(newEngine).toBeInstanceOf(VisualizationEngine);
      expect(mockLogger.createChild).toHaveBeenCalledWith('VisualizationEngine');
      expect(mockLogger.info).toHaveBeenCalledWith('VisualizationEngine initialized');
    });
  });

  describe('visualize', () => {
    const testFilePath = '/test/path/object-meta.xml';
    const mockVersionInfo: VersionInfo = {
      packageVersion: '61.0',
      sourceApiVersion: '61.0',
    };

    it('should successfully visualize a file', async () => {
      const mockPlugin = createMockPlugin('object', 'Object Visualizer', ['.object-meta.xml']);
      const mockData = { name: 'TestObject', fields: [] };

      mockPluginManager.findVisualizerPluginForFile.mockReturnValue(mockPlugin);
      (mockPlugin.parser.parse as jest.Mock).mockResolvedValue(mockData);
      (VersionInfoService.prototype.collectVersionInfo as jest.Mock).mockResolvedValue(
        mockVersionInfo
      );

      const result = await engine.visualize(testFilePath);

      expect(result).not.toBeNull();
      expect(result).toEqual({
        plugin: mockPlugin,
        data: mockData,
        validation: undefined,
        filePath: testFilePath,
        rendered: {
          html: '<html>Test HTML</html>',
        },
      });

      expect(mockPluginManager.findVisualizerPluginForFile).toHaveBeenCalledWith(testFilePath);
      expect(VersionInfoService.prototype.collectVersionInfo).toHaveBeenCalledWith(testFilePath);
      expect(mockPlugin.parser.parse).toHaveBeenCalledWith(testFilePath, mockVersionInfo);
      expect(mockLogger.info).toHaveBeenCalledWith(`Visualizing: ${testFilePath}`);
      expect(mockLogger.success).toHaveBeenCalledWith(
        'Metadata parsed, validated, and rendered successfully'
      );
    });

    it('should return null when no plugin found', async () => {
      mockPluginManager.findVisualizerPluginForFile.mockReturnValue(undefined);

      const result = await engine.visualize(testFilePath);

      expect(result).toBeNull();
      expect(mockLogger.warn).toHaveBeenCalledWith(
        `No visualizer plugin found to handle: ${testFilePath}`
      );
    });

    it('should visualize with validation when validator exists', async () => {
      const mockPlugin = createMockPlugin('object', 'Object Visualizer', ['.object-meta.xml'], {
        validate: jest.fn().mockReturnValue({
          valid: true,
          errors: [],
          warnings: ['Minor warning'],
        }),
      });
      const mockData = { name: 'TestObject' };

      mockPluginManager.findVisualizerPluginForFile.mockReturnValue(mockPlugin);
      (mockPlugin.parser.parse as jest.Mock).mockResolvedValue(mockData);
      (VersionInfoService.prototype.collectVersionInfo as jest.Mock).mockResolvedValue(
        mockVersionInfo
      );

      const result = await engine.visualize(testFilePath);

      expect(result).not.toBeNull();
      expect(result!.validation).toEqual({
        valid: true,
        errors: [],
        warnings: ['Minor warning'],
      });

      expect(mockPlugin.parser.validate).toHaveBeenCalledWith(mockData);
      expect(mockLogger.debug).toHaveBeenCalledWith('Validation warnings:', ['Minor warning']);
    });

    it('should return null when validation fails', async () => {
      const mockPlugin = createMockPlugin('object', 'Object Visualizer', ['.object-meta.xml'], {
        validate: jest.fn().mockReturnValue({
          valid: false,
          errors: ['Error 1', 'Error 2'],
          warnings: [],
        }),
      });
      const mockData = { name: 'TestObject' };

      mockPluginManager.findVisualizerPluginForFile.mockReturnValue(mockPlugin);
      (mockPlugin.parser.parse as jest.Mock).mockResolvedValue(mockData);
      (VersionInfoService.prototype.collectVersionInfo as jest.Mock).mockResolvedValue(
        mockVersionInfo
      );

      const result = await engine.visualize(testFilePath);

      expect(result).toBeNull();
      expect(mockLogger.error).toHaveBeenCalledWith('Validation errors found:', [
        'Error 1',
        'Error 2',
      ]);
    });

    it('should handle validation with warnings but no errors', async () => {
      const mockPlugin = createMockPlugin('object', 'Object Visualizer', ['.object-meta.xml'], {
        validate: jest.fn().mockReturnValue({
          valid: true,
          errors: [],
          warnings: ['Warning 1', 'Warning 2'],
        }),
      });
      const mockData = { name: 'TestObject' };

      mockPluginManager.findVisualizerPluginForFile.mockReturnValue(mockPlugin);
      (mockPlugin.parser.parse as jest.Mock).mockResolvedValue(mockData);
      (VersionInfoService.prototype.collectVersionInfo as jest.Mock).mockResolvedValue(
        mockVersionInfo
      );

      const result = await engine.visualize(testFilePath);

      expect(result).not.toBeNull();
      expect(result!.validation?.warnings).toEqual(['Warning 1', 'Warning 2']);
      expect(mockLogger.debug).toHaveBeenCalledWith('Validation warnings:', [
        'Warning 1',
        'Warning 2',
      ]);
    });

    it('should skip validation when validator does not exist', async () => {
      const mockPlugin = createMockPlugin('object', 'Object Visualizer', ['.object-meta.xml']);
      const mockData = { name: 'TestObject' };

      mockPluginManager.findVisualizerPluginForFile.mockReturnValue(mockPlugin);
      (mockPlugin.parser.parse as jest.Mock).mockResolvedValue(mockData);
      (VersionInfoService.prototype.collectVersionInfo as jest.Mock).mockResolvedValue(
        mockVersionInfo
      );

      const result = await engine.visualize(testFilePath);

      expect(result).not.toBeNull();
      expect(result!.validation).toBeUndefined();
      expect(mockLogger.debug).not.toHaveBeenCalledWith(
        expect.stringContaining('Validating parsed data')
      );
    });

    it('should return null when parsing fails', async () => {
      const mockPlugin = createMockPlugin('object', 'Object Visualizer', ['.object-meta.xml']);
      const parseError = new Error('Parse failed');

      mockPluginManager.findVisualizerPluginForFile.mockReturnValue(mockPlugin);
      (mockPlugin.parser.parse as jest.Mock).mockRejectedValue(parseError);
      (VersionInfoService.prototype.collectVersionInfo as jest.Mock).mockResolvedValue(
        mockVersionInfo
      );

      const result = await engine.visualize(testFilePath);

      expect(result).toBeNull();
      expect(mockLogger.error).toHaveBeenCalledWith(
        `Failed to visualize ${testFilePath}:`,
        parseError
      );
    });

    it('should return null when version info collection fails', async () => {
      const mockPlugin = createMockPlugin('object', 'Object Visualizer', ['.object-meta.xml']);
      const versionError = new Error('Version info failed');

      mockPluginManager.findVisualizerPluginForFile.mockReturnValue(mockPlugin);
      (VersionInfoService.prototype.collectVersionInfo as jest.Mock).mockRejectedValue(
        versionError
      );

      const result = await engine.visualize(testFilePath);

      expect(result).toBeNull();
      expect(mockLogger.error).toHaveBeenCalledWith(
        `Failed to visualize ${testFilePath}:`,
        versionError
      );
    });

    it('should return null when rendering fails', async () => {
      const mockPlugin = createMockPlugin('object', 'Object Visualizer', ['.object-meta.xml']);
      const mockData = { name: 'TestObject' };
      const renderError = new Error('Render failed');

      mockPluginManager.findVisualizerPluginForFile.mockReturnValue(mockPlugin);
      (mockPlugin.parser.parse as jest.Mock).mockResolvedValue(mockData);
      (VersionInfoService.prototype.collectVersionInfo as jest.Mock).mockResolvedValue(
        mockVersionInfo
      );
      (HtmlVizGenerator.generate as jest.Mock).mockImplementation(() => {
        throw renderError;
      });

      const result = await engine.visualize(testFilePath);

      expect(result).toBeNull();
      expect(mockLogger.error).toHaveBeenCalledWith('Error rendering visualization:', renderError);
    });

    it('should log plugin information when visualizing', async () => {
      const mockPlugin = createMockPlugin('object', 'Object Visualizer', ['.object-meta.xml']);
      const mockData = { name: 'TestObject' };

      mockPluginManager.findVisualizerPluginForFile.mockReturnValue(mockPlugin);
      (mockPlugin.parser.parse as jest.Mock).mockResolvedValue(mockData);
      (VersionInfoService.prototype.collectVersionInfo as jest.Mock).mockResolvedValue(
        mockVersionInfo
      );

      await engine.visualize(testFilePath);

      expect(mockLogger.info).toHaveBeenCalledWith('Using plugin: Object Visualizer (object)');
    });

    it('should handle plugin with unknown metadata', async () => {
      const mockPlugin = {
        getMetadataPluginInfo: jest.fn().mockReturnValue({
          id: 'unknown',
          name: 'Unknown',
          author: 'Test',
          filePatterns: ['.xml'],
        }),
        parser: {
          parse: jest.fn().mockResolvedValue({}),
        },
        canHandle: jest.fn(),
        metadata: { id: 'unknown', name: 'Unknown', filePatterns: ['.xml'] }, // Set metadata
      } as any;

      mockPluginManager.findVisualizerPluginForFile.mockReturnValue(mockPlugin);
      (VersionInfoService.prototype.collectVersionInfo as jest.Mock).mockResolvedValue(
        mockVersionInfo
      );

      const reactBuildPath = path.join('/test/react-builds', 'unknown', 'ui');
      const indexPath = path.join(reactBuildPath, 'index.html');

      (fs.existsSync as jest.Mock).mockImplementation((p: fs.PathLike) => {
        return p === reactBuildPath || p === indexPath;
      });

      await engine.visualize(testFilePath);

      expect(mockLogger.info).toHaveBeenCalledWith('Using plugin: Unknown (unknown)');
    });
  });

  describe('canVisualize', () => {
    it('should delegate to plugin manager', () => {
      mockPluginManager.isSupportedFileForVisualization.mockReturnValue(true);

      const result = engine.canVisualize('/test/file.xml');

      expect(result).toBe(true);
      expect(mockPluginManager.isSupportedFileForVisualization).toHaveBeenCalledWith(
        '/test/file.xml'
      );
    });

    it('should return false when file is not supported', () => {
      mockPluginManager.isSupportedFileForVisualization.mockReturnValue(false);

      const result = engine.canVisualize('/test/file.txt');

      expect(result).toBe(false);
    });
  });

  describe('getSupportedFilePatterns', () => {
    it('should delegate to plugin manager', () => {
      const patterns = ['.object-meta.xml', '.flow-meta.xml'];
      mockPluginManager.getSupportedFilePatterns.mockReturnValue(patterns);

      const result = engine.getSupportedFilePatterns();

      expect(result).toEqual(patterns);
      expect(mockPluginManager.getSupportedFilePatterns).toHaveBeenCalled();
    });
  });

  describe('dispose', () => {
    it('should log disposal', () => {
      engine.dispose();

      expect(mockLogger.info).toHaveBeenCalledWith('VisualizationEngine disposed');
    });
  });

  describe('processReactRendering', () => {
    const testFilePath = '/test/path/object-meta.xml';
    const mockPlugin = createMockPlugin('object', 'Object Visualizer', ['.object-meta.xml']);
    const mockData = { name: 'TestObject' };
    const mockVersionInfo: VersionInfo = {
      packageVersion: '61.0',
      sourceApiVersion: '61.0',
    };

    beforeEach(() => {
      mockPluginManager.findVisualizerPluginForFile.mockReturnValue(mockPlugin);
      (mockPlugin.parser.parse as jest.Mock).mockResolvedValue(mockData);
      (VersionInfoService.prototype.collectVersionInfo as jest.Mock).mockResolvedValue(
        mockVersionInfo
      );
    });

    it('should return null when React build directory does not exist', async () => {
      const reactBuildPath = path.join('/test/react-builds', 'object', 'ui');
      (fs.existsSync as jest.Mock).mockImplementation((p: fs.PathLike) => {
        if (p === reactBuildPath) {
          return false;
        }
        return true;
      });

      const result = await engine.visualize(testFilePath);

      expect(result).toBeNull();
      expect(mockLogger.error).toHaveBeenCalledWith(
        `Failed to visualize ${testFilePath}:`,
        expect.objectContaining({
          message: expect.stringContaining('React build directory not found'),
        })
      );
    });

    it('should return null when index.html does not exist', async () => {
      const reactBuildPath = path.join('/test/react-builds', 'object', 'ui');
      const indexPath = path.join(reactBuildPath, 'index.html');

      (fs.existsSync as jest.Mock).mockImplementation((p: fs.PathLike) => {
        if (p === indexPath) {
          return false;
        }
        return true;
      });

      const result = await engine.visualize(testFilePath);

      expect(result).toBeNull();
      expect(mockLogger.error).toHaveBeenCalledWith(
        `Failed to visualize ${testFilePath}:`,
        expect.objectContaining({
          message: expect.stringContaining('React build index.html not found'),
        })
      );
    });

    it('should successfully render when build directory and index.html exist', async () => {
      const reactBuildPath = path.join('/test/react-builds', 'object', 'ui');
      const indexPath = path.join(reactBuildPath, 'index.html');

      (fs.existsSync as jest.Mock).mockImplementation((p: fs.PathLike) => {
        return p === reactBuildPath || p === indexPath;
      });

      const result = await engine.visualize(testFilePath);

      expect(result).not.toBeNull();
      expect(result!.rendered.html).toBe('<html>Test HTML</html>');
      expect(HtmlVizGenerator.generate).toHaveBeenCalledWith({
        buildDir: reactBuildPath,
        pluginId: 'object',
        data: mockData,
        filePath: testFilePath,
      });
      expect(mockLogger.debug).toHaveBeenCalledWith(`Resolved React build path: ${reactBuildPath}`);
    });

    it('should log debug message for React plugin detection', async () => {
      const reactBuildPath = path.join('/test/react-builds', 'object', 'ui');
      const indexPath = path.join(reactBuildPath, 'index.html');

      (fs.existsSync as jest.Mock).mockImplementation((p: fs.PathLike) => {
        return p === reactBuildPath || p === indexPath;
      });

      await engine.visualize(testFilePath);

      expect(mockLogger.debug).toHaveBeenCalledWith('Auto-detecting React plugin: object');
    });
  });

  describe('edge cases', () => {
    it('should handle empty version info', async () => {
      const mockPlugin = createMockPlugin('object', 'Object Visualizer', ['.object-meta.xml']);
      const mockData = { name: 'TestObject' };
      const emptyVersionInfo: VersionInfo = {};

      mockPluginManager.findVisualizerPluginForFile.mockReturnValue(mockPlugin);
      (mockPlugin.parser.parse as jest.Mock).mockResolvedValue(mockData);
      (VersionInfoService.prototype.collectVersionInfo as jest.Mock).mockResolvedValue(
        emptyVersionInfo
      );

      const reactBuildPath = path.join('/test/react-builds', 'object', 'ui');
      const indexPath = path.join(reactBuildPath, 'index.html');

      (fs.existsSync as jest.Mock).mockImplementation((p: fs.PathLike) => {
        return p === reactBuildPath || p === indexPath;
      });

      const result = await engine.visualize('/test/file.xml');

      expect(result).not.toBeNull();
      expect(result).toBeDefined();
      expect(mockPlugin.parser.parse).toHaveBeenCalledWith('/test/file.xml', emptyVersionInfo);
    });

    it('should handle validation with empty errors array but valid false', async () => {
      const mockPlugin = createMockPlugin('object', 'Object Visualizer', ['.object-meta.xml'], {
        validate: jest.fn().mockReturnValue({
          valid: false,
          errors: [],
          warnings: [],
        }),
      });
      const mockData = { name: 'TestObject' };

      mockPluginManager.findVisualizerPluginForFile.mockReturnValue(mockPlugin);
      (mockPlugin.parser.parse as jest.Mock).mockResolvedValue(mockData);
      (VersionInfoService.prototype.collectVersionInfo as jest.Mock).mockResolvedValue({});

      const reactBuildPath = path.join('/test/react-builds', 'object', 'ui');
      const indexPath = path.join(reactBuildPath, 'index.html');

      (fs.existsSync as jest.Mock).mockImplementation((p: fs.PathLike) => {
        return p === reactBuildPath || p === indexPath;
      });

      // Should not throw because errors array is empty
      const result = await engine.visualize('/test/file.xml');

      expect(result).not.toBeNull();
      expect(result).toBeDefined();
    });

    it('should handle validation with undefined warnings', async () => {
      const mockPlugin = createMockPlugin('object', 'Object Visualizer', ['.object-meta.xml'], {
        validate: jest.fn().mockReturnValue({
          valid: true,
          errors: [],
          warnings: undefined,
        }),
      });
      const mockData = { name: 'TestObject' };

      mockPluginManager.findVisualizerPluginForFile.mockReturnValue(mockPlugin);
      (mockPlugin.parser.parse as jest.Mock).mockResolvedValue(mockData);
      (VersionInfoService.prototype.collectVersionInfo as jest.Mock).mockResolvedValue({});

      const reactBuildPath = path.join('/test/react-builds', 'object', 'ui');
      const indexPath = path.join(reactBuildPath, 'index.html');

      (fs.existsSync as jest.Mock).mockImplementation((p: fs.PathLike) => {
        return p === reactBuildPath || p === indexPath;
      });

      const result = await engine.visualize('/test/file.xml');

      expect(result).not.toBeNull();
      expect(result).toBeDefined();
      expect(result!.validation?.warnings).toBeUndefined();
    });
  });
});
