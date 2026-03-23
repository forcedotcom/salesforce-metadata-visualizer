/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import * as vscode from 'vscode';
import { LogLevel } from '@salesforce/metadata-core-sdk';
import { VisualizerLogger } from '../VisualizerLogger';

describe('VisualizerLogger', () => {
  let mockAppendLine: jest.Mock;

  beforeEach(() => {
    // Reset the static singleton between tests
    (VisualizerLogger as any).sharedChannel = undefined;

    // Get reference to the mock appendLine after construction
    mockAppendLine = jest.fn();
    (vscode.window.createOutputChannel as jest.Mock).mockReturnValue({
      appendLine: mockAppendLine,
      append: jest.fn(),
      show: jest.fn(),
      dispose: jest.fn(),
      clear: jest.fn(),
    });
  });

  describe('constructor', () => {
    it('should create an output channel with the correct name', () => {
      new VisualizerLogger();
      expect(vscode.window.createOutputChannel).toHaveBeenCalledWith(
        'Salesforce Metadata Visualizer'
      );
    });

    it('should default to Info level', () => {
      const logger = new VisualizerLogger();
      expect(logger.getLevel()).toBe(LogLevel.Info);
    });

    it('should set Debug level when debug is true', () => {
      const logger = new VisualizerLogger(true);
      expect(logger.getLevel()).toBe(LogLevel.Debug);
    });

    it('should reuse the shared channel on subsequent instances', () => {
      new VisualizerLogger();
      (vscode.window.createOutputChannel as jest.Mock).mockClear();
      new VisualizerLogger();
      expect(vscode.window.createOutputChannel).not.toHaveBeenCalled();
    });
  });

  describe('log formatting', () => {
    it('should format messages with timestamp, level, and message', () => {
      const logger = new VisualizerLogger();
      logger.log('INFO', 'test message');
      expect(mockAppendLine).toHaveBeenCalledTimes(1);
      const logged = mockAppendLine.mock.calls[0][0] as string;
      expect(logged).toMatch(/^\[.*\] \[INFO\] test message$/);
    });

    it('should include prefix when set via createChild', () => {
      const logger = new VisualizerLogger();
      const child = logger.createChild('MyPlugin');
      (child as VisualizerLogger).log('INFO', 'child message');
      const logged = mockAppendLine.mock.calls[0][0] as string;
      expect(logged).toContain('[MyPlugin]');
      expect(logged).toContain('child message');
    });

    it('should format object args as JSON', () => {
      const logger = new VisualizerLogger();
      logger.log('INFO', 'data:', { key: 'value' });
      expect(mockAppendLine).toHaveBeenCalledTimes(2);
      expect(mockAppendLine.mock.calls[1][0]).toContain('"key": "value"');
    });

    it('should format non-object args as strings', () => {
      const logger = new VisualizerLogger();
      logger.log('INFO', 'count:', 42);
      expect(mockAppendLine).toHaveBeenCalledTimes(2);
      expect(mockAppendLine.mock.calls[1][0]).toBe('42');
    });
  });

  describe('level filtering', () => {
    it('should suppress debug messages at Info level', () => {
      const logger = new VisualizerLogger(); // default Info
      logger.debug('debug message');
      expect(mockAppendLine).not.toHaveBeenCalled();
    });

    it('should allow debug messages at Debug level', () => {
      const logger = new VisualizerLogger(true);
      logger.debug('debug message');
      expect(mockAppendLine).toHaveBeenCalled();
      expect(mockAppendLine.mock.calls[0][0]).toContain('[DEBUG]');
    });

    it('should allow info messages at Info level', () => {
      const logger = new VisualizerLogger();
      logger.info('info message');
      expect(mockAppendLine).toHaveBeenCalled();
      expect(mockAppendLine.mock.calls[0][0]).toContain('[INFO]');
    });

    it('should allow warn messages at Info level', () => {
      const logger = new VisualizerLogger();
      logger.warn('warn message');
      expect(mockAppendLine).toHaveBeenCalled();
      expect(mockAppendLine.mock.calls[0][0]).toContain('[WARN]');
    });

    it('should log success messages at Info level', () => {
      const logger = new VisualizerLogger();
      logger.success('done');
      expect(mockAppendLine).toHaveBeenCalled();
      expect(mockAppendLine.mock.calls[0][0]).toContain('[SUCCESS]');
    });
  });

  describe('setLevel / getLevel', () => {
    it('should update the current log level', () => {
      const logger = new VisualizerLogger();
      logger.setLevel(LogLevel.Debug);
      expect(logger.getLevel()).toBe(LogLevel.Debug);
    });

    it('should affect filtering after level change', () => {
      const logger = new VisualizerLogger();
      logger.debug('suppressed');
      expect(mockAppendLine).not.toHaveBeenCalled();

      logger.setLevel(LogLevel.Debug);
      logger.debug('visible');
      expect(mockAppendLine).toHaveBeenCalled();
    });
  });

  describe('createChild', () => {
    it('should chain prefixes for nested children', () => {
      const logger = new VisualizerLogger();
      const child = logger.createChild('Parent');
      const grandChild = (child as VisualizerLogger).createChild('Child');
      (grandChild as VisualizerLogger).log('INFO', 'nested message');
      const logged = mockAppendLine.mock.calls[0][0] as string;
      expect(logged).toContain('[Parent:Child]');
    });

    it('should inherit log level from parent', () => {
      const logger = new VisualizerLogger(true);
      const child = logger.createChild('Test');
      expect((child as VisualizerLogger).getLevel()).toBe(LogLevel.Debug);
    });
  });
});
