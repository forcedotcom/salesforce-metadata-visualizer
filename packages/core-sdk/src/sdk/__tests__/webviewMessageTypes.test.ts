/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import { WebviewMessageType, VALID_MESSAGE_TYPES } from '../webviewMessageTypes';

describe('WebviewMessageTypes - postMessage validation', () => {
  describe('VALID_MESSAGE_TYPES whitelist', () => {
    it('should contain all WebviewMessageType values', () => {
      const typeValues = Object.values(WebviewMessageType);

      typeValues.forEach((type) => {
        expect(VALID_MESSAGE_TYPES.has(type)).toBe(true);
      });
    });

    it('should have same size as WebviewMessageType keys', () => {
      const typeCount = Object.keys(WebviewMessageType).length;
      expect(VALID_MESSAGE_TYPES.size).toBe(typeCount);
    });

    it('should contain PLUGIN_ERROR type', () => {
      expect(VALID_MESSAGE_TYPES.has('PLUGIN_ERROR')).toBe(true);
      expect(VALID_MESSAGE_TYPES.has(WebviewMessageType.PLUGIN_ERROR)).toBe(true);
    });

    it('should contain RETRY_VISUALIZATION type', () => {
      expect(VALID_MESSAGE_TYPES.has('RETRY_VISUALIZATION')).toBe(true);
      expect(VALID_MESSAGE_TYPES.has(WebviewMessageType.RETRY_VISUALIZATION)).toBe(true);
    });

    it('should contain CLOSE_VISUALIZER type', () => {
      expect(VALID_MESSAGE_TYPES.has('CLOSE_VISUALIZER')).toBe(true);
      expect(VALID_MESSAGE_TYPES.has(WebviewMessageType.CLOSE_VISUALIZER)).toBe(true);
    });

    it('should contain COPY_STACK_TRACE type', () => {
      expect(VALID_MESSAGE_TYPES.has('COPY_STACK_TRACE')).toBe(true);
      expect(VALID_MESSAGE_TYPES.has(WebviewMessageType.COPY_STACK_TRACE)).toBe(true);
    });

    it('should contain OPEN_SETTINGS type', () => {
      expect(VALID_MESSAGE_TYPES.has('openSettings')).toBe(true);
      expect(VALID_MESSAGE_TYPES.has(WebviewMessageType.OPEN_SETTINGS)).toBe(true);
    });

    it('should contain TELEMETRY_EVENT type', () => {
      expect(VALID_MESSAGE_TYPES.has('TELEMETRY_EVENT')).toBe(true);
      expect(VALID_MESSAGE_TYPES.has(WebviewMessageType.TELEMETRY_EVENT)).toBe(true);
    });

    it('should not contain unknown message types', () => {
      expect(VALID_MESSAGE_TYPES.has('UNKNOWN_TYPE')).toBe(false);
      expect(VALID_MESSAGE_TYPES.has('malicious_message')).toBe(false);
      expect(VALID_MESSAGE_TYPES.has('INJECT_SCRIPT')).toBe(false);
      expect(VALID_MESSAGE_TYPES.has('')).toBe(false);
    });

    it('should reject arbitrary strings not in whitelist', () => {
      const maliciousTypes = [
        'executeCommand',
        'eval',
        'XSS_ATTACK',
        '<script>alert(1)</script>',
        'undefined',
        'null',
      ];

      maliciousTypes.forEach((type) => {
        expect(VALID_MESSAGE_TYPES.has(type)).toBe(false);
      });
    });
  });

  describe('WebviewMessageType constant', () => {
    it('should have string values', () => {
      Object.values(WebviewMessageType).forEach((value) => {
        expect(typeof value).toBe('string');
      });
    });

    it('should have all expected keys', () => {
      expect(WebviewMessageType).toHaveProperty('PLUGIN_ERROR');
      expect(WebviewMessageType).toHaveProperty('RETRY_VISUALIZATION');
      expect(WebviewMessageType).toHaveProperty('CLOSE_VISUALIZER');
      expect(WebviewMessageType).toHaveProperty('COPY_STACK_TRACE');
      expect(WebviewMessageType).toHaveProperty('OPEN_SETTINGS');
    });
  });
});
