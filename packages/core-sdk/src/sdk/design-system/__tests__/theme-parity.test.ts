/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { DESIGN_SYSTEM_THEMES, isDesignSystemTheme, designSystemCssFileName } from '../themes.js';

/**
 * Extract the effective value of a CSS variable — the last declaration wins,
 * matching how the cascade resolves a repeated custom property.
 */
function extractColorValue(css: string, varName: string): string {
  const matches = [...css.matchAll(new RegExp(`${varName}\\s*:\\s*([^;]+);`, 'g'))];
  if (matches.length === 0) {
    throw new Error(`Variable ${varName} not found in CSS`);
  }
  return matches[matches.length - 1][1].trim();
}

/** Parse #rgb, #rrggbb, or rgb()/rgba() into [r,g,b] 0-255. Zero dependencies. */
function parseRgb(color: string): [number, number, number] {
  const c = color.trim();
  if (c.startsWith('#')) {
    const h = c.slice(1);
    const full =
      h.length === 3
        ? h
            .split('')
            .map((x) => x + x)
            .join('')
        : h;
    return [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16)) as [number, number, number];
  }
  const m = c.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
  if (!m) {
    throw new Error(`Unsupported color format: ${color}`);
  }
  return [Number(m[1]), Number(m[2]), Number(m[3])];
}

/**
 * WCAG 2.x contrast ratio. The asserted pairs (background, foreground, charts)
 * are all opaque, so alpha never affects a floor — we compare the solid color.
 */
function calculateContrast(color1: string, color2: string): number {
  const lum = (color: string): number => {
    const rgb = parseRgb(color).map((v) => {
      const s = v / 255;
      return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
  };
  const l1 = lum(color1);
  const l2 = lum(color2);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

// The base sheet references every `--vscode-*` var the light theme must supply.
const baseCss = readFileSync(resolve(__dirname, '../vscode-design-system.css'), 'utf-8');
// Read the AUTHORED theme source, not the composed dist output — hermetic, no build needed.
const lightCss = readFileSync(resolve(__dirname, '../themes/light.css'), 'utf-8');

describe('Design system theme catalog', () => {
  test('catalog contains exactly [light]', () => {
    expect([...DESIGN_SYSTEM_THEMES]).toEqual(['light']);
  });

  test('type guard accepts known themes and rejects everything else', () => {
    expect(isDesignSystemTheme('light')).toBe(true);
    expect(isDesignSystemTheme('dark')).toBe(false);
    expect(isDesignSystemTheme('')).toBe(false);
    expect(isDesignSystemTheme(null)).toBe(false);
    expect(isDesignSystemTheme(undefined)).toBe(false);
    expect(isDesignSystemTheme(42)).toBe(false);
    expect(isDesignSystemTheme({ theme: 'light' })).toBe(false);
  });

  test('filename resolver maps undefined to platform.css and a theme to its sheet', () => {
    expect(designSystemCssFileName()).toBe('platform.css');
    expect(designSystemCssFileName(undefined)).toBe('platform.css');
    expect(designSystemCssFileName('light')).toBe('light-design-system.css');
  });
});

describe('Light theme parity and WCAG compliance', () => {
  test('declares every --vscode-* var the base sheet references (and no strays)', () => {
    // References in the base sheet look like `var(--vscode-foo, fallback)`.
    const referencedVars = new Set(
      [...baseCss.matchAll(/var\(\s*(--vscode-[a-zA-Z0-9-]+)/g)].map((m) => m[1])
    );
    // The current base sheet reads exactly 58 distinct platform vars.
    expect(referencedVars.size).toBe(58);

    // Declarations in the theme look like `--vscode-foo: value;` at a property position.
    const declaredVars = new Set(
      [...lightCss.matchAll(/(^|[\s;{])(--vscode-[a-zA-Z0-9-]+)\s*:/g)].map((m) => m[2])
    );

    // Every referenced var must be declared, else it would fall to a dark fallback.
    expect([...referencedVars].filter((v) => !declaredVars.has(v))).toEqual([]);
    // No theme var may be declared that the base sheet never reads — catches typos/drift.
    expect([...declaredVars].filter((v) => !referencedVars.has(v))).toEqual([]);
  });

  test('body text meets WCAG-AA (>= 4.5:1)', () => {
    const bg = extractColorValue(lightCss, '--vscode-editor-background');
    const fg = extractColorValue(lightCss, '--vscode-foreground');
    expect(calculateContrast(bg, fg)).toBeGreaterThanOrEqual(4.5);
  });

  test('chart colors meet WCAG 1.4.11 non-text contrast (>= 3:1 on white)', () => {
    const chartVars = [
      '--vscode-charts-blue',
      '--vscode-charts-green',
      '--vscode-charts-red',
      '--vscode-charts-orange',
      '--vscode-charts-purple',
      '--vscode-charts-yellow',
      '--vscode-charts-lines',
    ];

    for (const varName of chartVars) {
      const color = extractColorValue(lightCss, varName);
      expect(calculateContrast('#ffffff', color)).toBeGreaterThanOrEqual(3.0);
    }
  });
});
