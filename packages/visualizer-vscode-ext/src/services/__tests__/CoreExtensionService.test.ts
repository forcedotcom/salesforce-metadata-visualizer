/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import { CoreExtensionService } from '../CoreExtensionService';

const mockGetExtension = jest.fn();
jest.mock('vscode', () => ({
  extensions: {
    getExtension: (...args: any[]) => mockGetExtension(...args),
  },
}));

const mockTelemetryService = {
  initializeService: jest.fn().mockResolvedValue(undefined),
  sendCommandEvent: jest.fn(),
  sendException: jest.fn(),
  isTelemetryExtensionConfigurationEnabled: jest.fn(() => true),
  sendExtensionActivationEvent: jest.fn(),
  sendExtensionDeactivationEvent: jest.fn(),
};

const mockCoreExtension = {
  isActive: true,
  activate: jest.fn().mockResolvedValue(undefined),
  exports: {
    services: {
      TelemetryService: {
        getInstance: jest.fn(() => mockTelemetryService),
      },
    },
  },
};

const mockContext = {
  extension: {
    packageJSON: { name: 'test-ext' },
  },
  subscriptions: [],
} as any;

beforeEach(() => {
  jest.clearAllMocks();
  CoreExtensionService.resetForTesting();
  mockGetExtension.mockReturnValue(mockCoreExtension);
});

describe('CoreExtensionService', () => {
  describe('loadDependencies', () => {
    it('initializes telemetry on happy path', async () => {
      await CoreExtensionService.loadDependencies(mockContext);

      expect(CoreExtensionService.isInitialized()).toBe(true);
      expect(mockTelemetryService.initializeService).toHaveBeenCalledWith(mockContext);
    });

    it('activates extension if not active', async () => {
      mockCoreExtension.isActive = false;
      try {
        await CoreExtensionService.loadDependencies(mockContext);
        expect(mockCoreExtension.activate).toHaveBeenCalled();
      } finally {
        mockCoreExtension.isActive = true;
      }
    });

    it('throws when extension is not found', async () => {
      mockGetExtension.mockReturnValue(undefined);

      await expect(CoreExtensionService.loadDependencies(mockContext)).rejects.toThrow(/not found/);
    });

    it('throws when API is missing TelemetryService', async () => {
      const originalExports = mockCoreExtension.exports;
      mockCoreExtension.exports = { services: {} } as any;
      try {
        await expect(CoreExtensionService.loadDependencies(mockContext)).rejects.toThrow(
          /missing/i
        );
      } finally {
        mockCoreExtension.exports = originalExports;
      }
    });

    it('skips if already initialized', async () => {
      await CoreExtensionService.loadDependencies(mockContext);
      jest.clearAllMocks();

      await CoreExtensionService.loadDependencies(mockContext);
      expect(mockGetExtension).not.toHaveBeenCalled();
    });

    it('throws when getInstance() returns an invalid object', async () => {
      mockCoreExtension.exports.services.TelemetryService.getInstance.mockReturnValueOnce(
        undefined as any
      );

      await expect(CoreExtensionService.loadDependencies(mockContext)).rejects.toThrow();
      expect(CoreExtensionService.isInitialized()).toBe(false);
    });

    it('throws when initializeService() rejects', async () => {
      mockTelemetryService.initializeService.mockRejectedValueOnce(
        new Error('telemetry init failed')
      );

      await expect(CoreExtensionService.loadDependencies(mockContext)).rejects.toThrow(
        'telemetry init failed'
      );
      expect(CoreExtensionService.isInitialized()).toBe(false);
    });
  });

  describe('getTelemetryService', () => {
    it('throws before initialization', () => {
      expect(() => CoreExtensionService.getTelemetryService()).toThrow(/not initialized/i);
    });

    it('returns telemetry service after initialization', async () => {
      await CoreExtensionService.loadDependencies(mockContext);
      expect(CoreExtensionService.getTelemetryService()).toBe(mockTelemetryService);
    });
  });

  describe('isInitialized', () => {
    it('returns false before loadDependencies', () => {
      expect(CoreExtensionService.isInitialized()).toBe(false);
    });

    it('returns true after loadDependencies', async () => {
      await CoreExtensionService.loadDependencies(mockContext);
      expect(CoreExtensionService.isInitialized()).toBe(true);
    });
  });
});
