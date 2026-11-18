/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import type { IFileSystem } from '@salesforce/metadata-core-sdk';
import { getAllVisualizablePlugins } from '../createWebVisualizationEngine.js';
import { WebVisualizationEngine } from '../WebVisualizationEngine.js';
import type { WebAdapterOptions } from '../types/WebAdapterOptions.js';

const mockLoadPlugins = jest.fn();
const mockGetAll = jest.fn();
const mockUnregister = jest.fn();

jest.mock('../internal/bundledRoot.js', () => ({ resolveBundledRoot: () => '/tmp/dist' }));

jest.mock('@salesforce/metadata-visualizer-core', () => ({
  PluginManager: jest.fn().mockImplementation(() => ({
    loadPlugins: mockLoadPlugins,
    getAllVisualizerPlugins: mockGetAll,
    unregisterVisualizer: mockUnregister,
  })),
  VisualizationEngine: jest.fn(),
}));

const meta = { id: 'p1', name: 'Plugin One', filePatterns: ['*.p1'], priority: 3 };
const expected = [{ id: 'p1', displayName: 'Plugin One', filePatterns: ['*.p1'], priority: 3 }];
const opts = { fileSystem: {} as IFileSystem } as WebAdapterOptions;

describe('getAllVisualizablePlugins', () => {
  beforeEach(() => {
    mockLoadPlugins.mockReset();
    mockGetAll.mockReset();
    mockUnregister.mockReset();
  });

  it('engine form returns the same list as the class method', () => {
    const engine = { getAllVisualizablePlugins: jest.fn(() => expected) };
    expect(getAllVisualizablePlugins(engine as unknown as WebVisualizationEngine)).toBe(expected);
    expect(engine.getAllVisualizablePlugins).toHaveBeenCalledTimes(1);
  });

  it('engine form propagates the disposed throw', () => {
    const engine = {
      getAllVisualizablePlugins: () => {
        throw new Error('WebVisualizationEngine has been disposed');
      },
    };
    expect(() => getAllVisualizablePlugins(engine as unknown as WebVisualizationEngine)).toThrow(
      'disposed'
    );
  });

  it('throws when the argument is missing', () => {
    expect(() => getAllVisualizablePlugins(undefined as unknown as WebAdapterOptions)).toThrow(
      'Either engine or web adapter options must be provided'
    );
  });

  it('throws synchronously when opts.fileSystem is missing', () => {
    expect(() => getAllVisualizablePlugins({} as WebAdapterOptions)).toThrow(
      'opts.fileSystem is required'
    );
  });

  it('opts form returns plugins and unregisters them afterwards', async () => {
    mockLoadPlugins.mockResolvedValue(undefined);
    mockGetAll.mockReturnValue([{ metadata: meta }]);

    await expect(getAllVisualizablePlugins(opts)).resolves.toEqual(expected);
    expect(mockUnregister).toHaveBeenCalledWith('p1');
  });

  it('opts form unregisters plugins when loadPlugins throws', async () => {
    mockLoadPlugins.mockRejectedValue(new Error('boom'));
    mockGetAll.mockReturnValue([{ metadata: meta }]);

    await expect(getAllVisualizablePlugins(opts)).rejects.toThrow('boom');
    expect(mockUnregister).toHaveBeenCalledWith('p1');
  });
});
