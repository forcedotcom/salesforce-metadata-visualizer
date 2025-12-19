/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

export { colorTokens, shadowTokens } from './tokens/colors';
export { spacingTokens, borderRadiusTokens } from './tokens/spacing';
export {
  fontFamilyTokens,
  fontSizeTokens,
  fontWeightTokens,
  lineHeightTokens,
} from './tokens/typography';

// Runtime utilities for resolving design tokens to actual values
export { getCSSVariableValue, getCSSVariableValues, resolveTokens, cssVar } from './utils';

// CSS file should be imported in your main CSS or component files:
// @import '../design-system/vscode-design-system.css';
