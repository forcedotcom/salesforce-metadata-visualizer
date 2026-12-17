/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  DESIGN_SYSTEM_THEMES,
  isDesignSystemTheme,
  designSystemCssFileName,
  type DesignSystemTheme,
} from '../themes.js';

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
// Read the AUTHORED theme sources, not the composed dist output — hermetic, no build needed.
const themeCss = (theme: string) =>
  readFileSync(resolve(__dirname, `../themes/${theme}.css`), 'utf-8');

describe('Design system theme catalog', () => {
  test('catalog contains exactly [light, navy-dark]', () => {
    expect([...DESIGN_SYSTEM_THEMES]).toEqual(['light', 'navy-dark']);
  });

  test('type guard accepts known themes and rejects everything else', () => {
    expect(isDesignSystemTheme('light')).toBe(true);
    expect(isDesignSystemTheme('navy-dark')).toBe(true);
    expect(isDesignSystemTheme('solarized')).toBe(false);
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
    expect(designSystemCssFileName('navy-dark')).toBe('navy-dark-design-system.css');
  });
});

// Typed as a Record so a new theme fails to compile until it picks a color-scheme.
const COLOR_SCHEME: Record<DesignSystemTheme, 'light' | 'dark'> = {
  light: 'light',
  'navy-dark': 'dark',
};

describe.each(DESIGN_SYSTEM_THEMES)('%s theme parity and WCAG compliance', (theme) => {
  const css = themeCss(theme);

  test('declares every --vscode-* var the base sheet references (and no strays)', () => {
    // References in the base sheet look like `var(--vscode-foo, fallback)`.
    const referencedVars = new Set(
      [...baseCss.matchAll(/var\(\s*(--vscode-[a-zA-Z0-9-]+)/g)].map((m) => m[1])
    );
    // The current base sheet reads exactly 58 distinct platform vars.
    expect(referencedVars.size).toBe(58);

    // Declarations in the theme look like `--vscode-foo: value;` at a property position.
    const declaredVars = new Set(
      [...css.matchAll(/(^|[\s;{])(--vscode-[a-zA-Z0-9-]+)\s*:/g)].map((m) => m[2])
    );

    // Every referenced var must be declared, else it would fall to a dark fallback.
    expect([...referencedVars].filter((v) => !declaredVars.has(v))).toEqual([]);
    // No theme var may be declared that the base sheet never reads — catches typos/drift.
    expect([...declaredVars].filter((v) => !referencedVars.has(v))).toEqual([]);
  });

  test('declares color-scheme matching the theme', () => {
    expect(css).toMatch(new RegExp(`color-scheme:\\s*${COLOR_SCHEME[theme]};`));
  });

  // The canvas the visualization actually paints on. Read it rather than
  // hardcoding #ffffff so a future off-white canvas re-validates automatically.
  const CANVAS = () => extractColorValue(css, '--vscode-editor-background');
  // A node/surface is where syntax primitives and node text are rendered.
  const NODE_BG = () => extractColorValue(css, '--vscode-editorWidget-background');

  test('body and shell text meet WCAG-AA (>= 4.5:1)', () => {
    const bg = CANVAS();
    // fg on the canvas, plus secondary text and node text on the node surface.
    const textPairs: Array<[string, string]> = [
      ['--vscode-foreground', bg],
      ['--vscode-descriptionForeground', bg],
      ['--vscode-foreground', NODE_BG()],
      ['--vscode-descriptionForeground', NODE_BG()],
      ['--vscode-textLink-foreground', bg],
      ['--vscode-textPreformat-foreground', bg],
      ['--vscode-errorForeground', bg],
    ];
    for (const [fgVar, against] of textPairs) {
      const fg = extractColorValue(css, fgVar);
      expect(calculateContrast(fg, against)).toBeGreaterThanOrEqual(4.5);
    }
  });

  test('foreground-on-background text pairs meet WCAG-AA (>= 4.5:1)', () => {
    // Colors used as text ON a colored fill (button label, badge, selected row).
    const pairs: Array<[string, string]> = [
      ['--vscode-button-foreground', '--vscode-button-background'],
      ['--vscode-button-secondaryForeground', '--vscode-button-secondaryBackground'],
      ['--vscode-badge-foreground', '--vscode-badge-background'],
      ['--vscode-list-activeSelectionForeground', '--vscode-list-activeSelectionBackground'],
    ];
    for (const [fgVar, bgVar] of pairs) {
      const fg = extractColorValue(css, fgVar);
      const bg = extractColorValue(css, bgVar);
      expect(calculateContrast(fg, bg)).toBeGreaterThanOrEqual(4.5);
    }
  });

  test('syntax primitives rendered as text meet WCAG-AA on the node surface (>= 4.5:1)', () => {
    const nodeBg = NODE_BG();
    const syntaxTextVars = [
      '--vscode-debugTokenExpression-string',
      '--vscode-debugTokenExpression-number', // tightest margin in the sheet (~4.95:1)
      '--vscode-debugTokenExpression-boolean',
      '--vscode-debugTokenExpression-name',
      '--vscode-symbolIcon-propertyForeground',
    ];
    for (const varName of syntaxTextVars) {
      const color = extractColorValue(css, varName);
      expect(calculateContrast(color, nodeBg)).toBeGreaterThanOrEqual(4.5);
    }
  });

  test('graphical colors meet WCAG 1.4.11 non-text contrast (>= 3:1)', () => {
    const canvas = CANVAS();
    const nodeBg = NODE_BG();
    // Charts/accents/edges/status dots on the canvas — meaningful non-text graphics.
    const onCanvas = [
      '--vscode-charts-blue',
      '--vscode-charts-green',
      '--vscode-charts-red',
      '--vscode-charts-orange',
      '--vscode-charts-purple',
      '--vscode-charts-yellow',
      '--vscode-charts-lines',
      '--vscode-terminal-ansiGreen',
      '--vscode-terminal-ansiCyan',
      '--vscode-terminal-ansiYellow',
    ];
    for (const varName of onCanvas) {
      const color = extractColorValue(css, varName);
      expect(calculateContrast(color, canvas)).toBeGreaterThanOrEqual(3.0);
    }
    // The class icon is a graphical glyph rendered on the node surface.
    expect(
      calculateContrast(extractColorValue(css, '--vscode-symbolIcon-classForeground'), nodeBg)
    ).toBeGreaterThanOrEqual(3.0);
  });

  test('error border meets WCAG 1.4.11 non-text contrast (>= 3:1) on the error background', () => {
    const border = extractColorValue(css, '--vscode-inputValidation-errorBorder');
    const bg = extractColorValue(css, '--vscode-inputValidation-errorBackground');
    expect(calculateContrast(border, bg)).toBeGreaterThanOrEqual(3.0);
  });

  test('trailing "N.NN:1 on <bg>" ratio comments match the computed contrast', () => {
    const backgrounds: Record<string, string> = {
      canvas: CANVAS(),
      surface: NODE_BG(),
      panel: extractColorValue(css, '--vscode-panel-background'),
      white: '#ffffff',
    };
    let checked = 0;
    const stale: string[] = [];
    for (const line of css.split('\n')) {
      const decl = line.match(/^\s*(--vscode-[a-zA-Z0-9-]+)\s*:\s*([^;]+);\s*\/\*(.*)\*\//);
      if (!decl) {
        continue;
      }
      const [, varName, value, comment] = decl;
      for (const m of comment.matchAll(
        /(\d+\.\d+):1 on (canvas|surface|panel|white|#[0-9a-fA-F]{3,6})/g
      )) {
        const bg = backgrounds[m[2]] ?? m[2];
        const actual = calculateContrast(value.trim(), bg);
        if (Math.abs(actual - Number(m[1])) > 0.01) {
          stale.push(
            `${varName}: comment says ${m[1]}:1 on ${m[2]}, computed ${actual.toFixed(2)}:1`
          );
        }
        checked++;
      }
    }
    expect(stale).toEqual([]);
    // Guard against the parser silently matching nothing.
    expect(checked).toBeGreaterThan(0);
  });
});

describe('navy-dark theme secondary text contrast', () => {
  test('descriptionForeground is high-contrast (>= 7:1) on canvas, surface and panel', () => {
    const css = themeCss('navy-dark');
    const fg = extractColorValue(css, '--vscode-descriptionForeground');
    for (const bgVar of [
      '--vscode-editor-background',
      '--vscode-editorWidget-background',
      '--vscode-panel-background',
    ]) {
      expect(calculateContrast(fg, extractColorValue(css, bgVar))).toBeGreaterThanOrEqual(7);
    }
  });
});

// Scoped to navy-dark: light.css borders (#d4d4d4 on white) are decorative and sit below 3:1.
describe('navy-dark theme control border contrast', () => {
  test('input, dropdown and focus borders meet WCAG 1.4.11 (>= 3:1) on canvas, surface and input fill', () => {
    const css = themeCss('navy-dark');
    const backgrounds = [
      '--vscode-editor-background',
      '--vscode-editorWidget-background',
      '--vscode-input-background',
    ].map((bgVar) => extractColorValue(css, bgVar));
    for (const borderVar of [
      '--vscode-input-border',
      '--vscode-dropdown-border',
      '--vscode-focusBorder',
    ]) {
      const border = extractColorValue(css, borderVar);
      for (const bg of backgrounds) {
        expect(calculateContrast(border, bg)).toBeGreaterThanOrEqual(3.0);
      }
    }
  });
});
