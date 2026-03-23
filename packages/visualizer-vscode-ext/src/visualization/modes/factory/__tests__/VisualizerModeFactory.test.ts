/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

jest.mock('@salesforce/metadata-core-sdk', () => ({
  Logger: jest.fn().mockImplementation(() => ({
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
    debug: jest.fn(),
  })),
}));

import { VisualizerModeFactory } from '../VisualizerModeFactory';
import { VisualizationMode } from '../../../../types/VisualizationMode';
import { ProCodeVisualizerMode } from '../../implementations/ProCodeVisualizerMode';
import { EasyVisualizerMode } from '../../implementations/EasyVisualizerMode';

describe('VisualizerModeFactory', () => {
  describe('getMode', () => {
    it('returns ProCodeVisualizerMode for PRO_CODE', () => {
      const mode = VisualizerModeFactory.getMode(VisualizationMode.PRO_CODE);
      expect(mode).toBeInstanceOf(ProCodeVisualizerMode);
    });

    it('returns EasyVisualizerMode for EASY_MODE', () => {
      const mode = VisualizerModeFactory.getMode(VisualizationMode.EASY_MODE);
      expect(mode).toBeInstanceOf(EasyVisualizerMode);
    });

    it('throws for unknown mode', () => {
      expect(() => VisualizerModeFactory.getMode('unknown' as VisualizationMode)).toThrow(
        /no mode implementation found/i
      );
    });
  });

  describe('hasMode', () => {
    it('returns true for registered modes', () => {
      expect(VisualizerModeFactory.hasMode(VisualizationMode.PRO_CODE)).toBe(true);
      expect(VisualizerModeFactory.hasMode(VisualizationMode.EASY_MODE)).toBe(true);
    });

    it('returns false for unregistered modes', () => {
      expect(VisualizerModeFactory.hasMode('nope' as VisualizationMode)).toBe(false);
    });
  });

  describe('getRegisteredModes', () => {
    it('returns all registered mode keys', () => {
      const modes = VisualizerModeFactory.getRegisteredModes();
      expect(modes).toContain(VisualizationMode.PRO_CODE);
      expect(modes).toContain(VisualizationMode.EASY_MODE);
    });
  });

  describe('registerMode', () => {
    afterEach(() => {
      VisualizerModeFactory.registerMode(VisualizationMode.PRO_CODE, new ProCodeVisualizerMode());
    });

    it('overwrites an existing mode', () => {
      const custom = new EasyVisualizerMode();
      VisualizerModeFactory.registerMode(VisualizationMode.PRO_CODE, custom);
      expect(VisualizerModeFactory.getMode(VisualizationMode.PRO_CODE)).toBe(custom);
    });
  });
});
