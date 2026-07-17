/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

export { colorTokens, shadowTokens } from './tokens/colors.js';
export { spacingTokens, borderRadiusTokens } from './tokens/spacing.js';
export {
  fontFamilyTokens,
  fontSizeTokens,
  fontWeightTokens,
  lineHeightTokens,
} from './tokens/typography.js';

// Runtime utilities for resolving design tokens to actual values
export { getCSSVariableValue, getCSSVariableValues, resolveTokens, cssVar } from './utils.js';

// Theme catalog: authored `--vscode-*` layers consumed by theme-aware hosts (e.g. the web adapter)
export { DESIGN_SYSTEM_THEMES, isDesignSystemTheme, designSystemCssFileName } from './themes.js';
export type { DesignSystemTheme } from './themes.js';
