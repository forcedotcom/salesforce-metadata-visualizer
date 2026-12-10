/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

/**
 * Available design system themes.
 * Each theme provides a full `--vscode-*` variable layer that the base
 * sheet (`vscode-design-system.css`) reads for its `--mv-*` token definitions.
 *
 * The default (no-theme) sheet is not a catalog entry: the base sheet's own
 * inline `var(--vscode-*, <dark-fallback>)` defaults render VS Code dark
 * (#1e1e1e) when nothing declares the `--vscode-*` layer. The `navy_dark` theme is
 * separate: it declares the Builder Central "Cascade" navy layer.
 */
export const DESIGN_SYSTEM_THEMES = ['light', 'navy_dark'] as const;

/**
 * Union of valid theme names.
 */
export type DesignSystemTheme = (typeof DESIGN_SYSTEM_THEMES)[number];

/**
 * Type guard: checks if a value is a valid theme name.
 * Use this to validate user input before passing to theme-aware APIs.
 */
export function isDesignSystemTheme(val: unknown): val is DesignSystemTheme {
  return typeof val === 'string' && (DESIGN_SYSTEM_THEMES as readonly string[]).includes(val);
}

/**
 * Resolve a theme to its CSS filename.
 * @param theme - Optional theme name. Undefined resolves to the default (dark-fallback) sheet.
 * @returns CSS filename (`'platform.css'` for undefined, `'<theme>-design-system.css'` otherwise)
 */
export function designSystemCssFileName(theme?: DesignSystemTheme): string {
  return theme ? `${theme}-design-system.css` : 'platform.css';
}
