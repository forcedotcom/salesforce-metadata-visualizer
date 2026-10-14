/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import * as vscode from 'vscode';
import { VisualizerConfigStore } from '../VisualizerConfigStore';

describe('VisualizerConfigStore', () => {
  beforeEach(() => {
    VisualizerConfigStore.reset();
    jest.clearAllMocks();
  });

  describe('initialize', () => {
    it('should store the extension ID from context', () => {
      const mockContext = {
        extension: { id: 'salesforce.metadata-visualizer' },
      } as unknown as vscode.ExtensionContext;

      VisualizerConfigStore.initialize(mockContext);
      expect(VisualizerConfigStore.EXTENSION_ID).toBe('salesforce.metadata-visualizer');
    });
  });

  describe('EXTENSION_ID getter', () => {
    it('should return empty string and warn when not initialized', () => {
      const mockLogger = { warn: jest.fn(), info: jest.fn(), error: jest.fn(), debug: jest.fn() };
      VisualizerConfigStore.setLogger(mockLogger as any);

      const id = VisualizerConfigStore.EXTENSION_ID;
      expect(id).toBe('');
      expect(mockLogger.warn).toHaveBeenCalledWith(
        expect.stringContaining('Extension ID not initialized')
      );
    });

    it('should return extension ID without warning when initialized', () => {
      const mockLogger = { warn: jest.fn(), info: jest.fn(), error: jest.fn(), debug: jest.fn() };
      VisualizerConfigStore.setLogger(mockLogger as any);
      const mockContext = {
        extension: { id: 'test.extension' },
      } as unknown as vscode.ExtensionContext;

      VisualizerConfigStore.initialize(mockContext);
      const id = VisualizerConfigStore.EXTENSION_ID;
      expect(id).toBe('test.extension');
      expect(mockLogger.warn).not.toHaveBeenCalled();
    });
  });

  describe('get', () => {
    it('should delegate to vscode.workspace.getConfiguration with correct section', () => {
      const mockGet = jest.fn().mockReturnValue('mockValue');
      (vscode.workspace.getConfiguration as jest.Mock).mockReturnValue({
        get: mockGet,
      });

      const store = new VisualizerConfigStore();
      const result = store.get('someKey', 'default');

      expect(vscode.workspace.getConfiguration).toHaveBeenCalledWith(
        'salesforce.metadataVisualizer'
      );
      expect(mockGet).toHaveBeenCalledWith('someKey', 'default');
      expect(result).toBe('mockValue');
    });

    it('should return undefined when no default and key not found', () => {
      const mockGet = jest.fn().mockReturnValue(undefined);
      (vscode.workspace.getConfiguration as jest.Mock).mockReturnValue({
        get: mockGet,
      });

      const store = new VisualizerConfigStore();
      const result = store.get('missingKey');
      expect(result).toBeUndefined();
    });

    it('should resolve resource-scoped settings against the supplied resource', () => {
      const mockGet = jest.fn().mockReturnValue(true);
      (vscode.workspace.getConfiguration as jest.Mock).mockReturnValue({
        get: mockGet,
      });
      const resource = vscode.Uri.file(
        '/workspace/force-app/main/default/flows/Example.flow-meta.xml'
      );

      const result = new VisualizerConfigStore().get('enableSelectToEdit', false, resource);

      expect(vscode.workspace.getConfiguration).toHaveBeenCalledWith(
        'salesforce.metadataVisualizer',
        resource
      );
      expect(mockGet).toHaveBeenCalledWith('enableSelectToEdit', false);
      expect(result).toBe(true);
    });
  });

  describe('getSettingsFilterQuery', () => {
    it('should return filter query with extension ID', () => {
      const mockContext = {
        extension: { id: 'salesforce.metadata-visualizer' },
      } as unknown as vscode.ExtensionContext;

      VisualizerConfigStore.initialize(mockContext);
      expect(VisualizerConfigStore.getSettingsFilterQuery()).toBe(
        '@ext:salesforce.metadata-visualizer'
      );
    });

    it('should return filter query with empty ID when not initialized', () => {
      expect(VisualizerConfigStore.getSettingsFilterQuery()).toBe('@ext:');
    });
  });
});
