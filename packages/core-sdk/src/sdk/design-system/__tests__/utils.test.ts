/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import { getCSSVariableValue, getCSSVariableValues, resolveTokens, cssVar } from '../utils.js';

describe('design-system utils', () => {
  afterEach(() => {
    delete (globalThis as any).window;
    delete (globalThis as any).document;
    delete (globalThis as any).getComputedStyle;
  });

  describe('getCSSVariableValue', () => {
    it('returns variable name as-is in non-browser context', () => {
      expect(getCSSVariableValue('--my-color')).toBe('--my-color');
    });

    it('resolves CSS variable in browser context', () => {
      (globalThis as any).window = {};
      (globalThis as any).document = { documentElement: {} };
      (globalThis as any).getComputedStyle = jest.fn().mockReturnValue({
        getPropertyValue: jest.fn().mockReturnValue('  #ff0000  '),
      });

      expect(getCSSVariableValue('--my-color')).toBe('#ff0000');
    });

    it('returns variable when document is missing', () => {
      (globalThis as any).window = {};
      expect(getCSSVariableValue('--my-color')).toBe('--my-color');
    });
  });

  describe('getCSSVariableValues', () => {
    it('maps multiple variables in non-browser context', () => {
      const result = getCSSVariableValues(['--color-a', '--color-b']);
      expect(result).toEqual({
        '--color-a': '--color-a',
        '--color-b': '--color-b',
      });
    });
  });

  describe('resolveTokens', () => {
    it('resolves CSS variable strings (--prefixed)', () => {
      const result = resolveTokens({ primary: '--my-color', size: 16 });
      expect(result.primary).toBe('--my-color');
      expect(result.size).toBe(16);
    });

    it('recursively resolves nested objects', () => {
      const result = resolveTokens({
        colors: { bg: '--bg-color', fg: '--fg-color' },
      });
      expect(result.colors).toEqual({
        bg: '--bg-color',
        fg: '--fg-color',
      });
    });

    it('passes through non-string, non-object values', () => {
      const result = resolveTokens({ count: 42, active: true });
      expect(result).toEqual({ count: 42, active: true });
    });

    it('passes through strings that do not start with --', () => {
      const result = resolveTokens({ label: 'hello' });
      expect(result).toEqual({ label: 'hello' });
    });
  });

  describe('cssVar', () => {
    it('wraps variable in var() syntax', () => {
      expect(cssVar('--my-color')).toBe('var(--my-color)');
    });
  });
});
