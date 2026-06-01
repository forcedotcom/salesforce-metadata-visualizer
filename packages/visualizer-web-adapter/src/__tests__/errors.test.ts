/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import { AssetNotFoundError, PluginNotFoundError, UnknownFileTypeError } from '../errors/index.js';

describe('errors', () => {
  describe('PluginNotFoundError', () => {
    it('embeds the pluginId in the message', () => {
      const err = new PluginNotFoundError('schema');
      expect(err.message).toBe('Plugin not found: schema');
    });

    it('sets a stable name for HTTP error mapping', () => {
      expect(new PluginNotFoundError('x').name).toBe('PluginNotFoundError');
    });

    it('is throwable and catchable as a real Error', () => {
      try {
        throw new PluginNotFoundError('schema');
      } catch (caught) {
        expect(caught).toBeInstanceOf(PluginNotFoundError);
        expect(caught).toBeInstanceOf(Error);
      }
    });
  });

  describe('UnknownFileTypeError', () => {
    it('embeds the file name in the message', () => {
      const err = new UnknownFileTypeError('Unknown.foo');
      expect(err.message).toBe('No registered plugin handles file: Unknown.foo');
    });

    it('sets a stable name for HTTP error mapping', () => {
      expect(new UnknownFileTypeError('x').name).toBe('UnknownFileTypeError');
    });

    it('is distinct from PluginNotFoundError', () => {
      const err = new UnknownFileTypeError('x');
      expect(err).not.toBeInstanceOf(PluginNotFoundError);
    });
  });

  describe('AssetNotFoundError', () => {
    it('embeds plugin id and relative path', () => {
      const err = new AssetNotFoundError('schema', 'assets/index.js');
      expect(err.message).toBe('Plugin asset not found: schema/assets/index.js');
    });

    it('sets a stable name for HTTP error mapping', () => {
      expect(new AssetNotFoundError('x', 'y').name).toBe('AssetNotFoundError');
    });

    it('does not collide with the plugin-level error type', () => {
      const err = new AssetNotFoundError('schema', 'a.css');
      expect(err).not.toBeInstanceOf(PluginNotFoundError);
      expect(err).not.toBeInstanceOf(UnknownFileTypeError);
    });
  });
});
