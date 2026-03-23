/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import * as vscode from 'vscode';
import { VisualizerConfigStore } from '../VisualizerConfigStore';

describe('VisualizerConfigStore', () => {
  beforeEach(() => {
    // Reset static extensionId between tests
    (VisualizerConfigStore as any).extensionId = '';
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
      const warnSpy = jest.spyOn(console, 'warn').mockImplementation();
      const id = VisualizerConfigStore.EXTENSION_ID;
      expect(id).toBe('');
      expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining('Extension ID not initialized'));
      warnSpy.mockRestore();
    });

    it('should return extension ID without warning when initialized', () => {
      const warnSpy = jest.spyOn(console, 'warn').mockImplementation();
      const mockContext = {
        extension: { id: 'test.extension' },
      } as unknown as vscode.ExtensionContext;

      VisualizerConfigStore.initialize(mockContext);
      const id = VisualizerConfigStore.EXTENSION_ID;
      expect(id).toBe('test.extension');
      expect(warnSpy).not.toHaveBeenCalled();
      warnSpy.mockRestore();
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
      const warnSpy = jest.spyOn(console, 'warn').mockImplementation();
      expect(VisualizerConfigStore.getSettingsFilterQuery()).toBe('@ext:');
      warnSpy.mockRestore();
    });
  });
});
