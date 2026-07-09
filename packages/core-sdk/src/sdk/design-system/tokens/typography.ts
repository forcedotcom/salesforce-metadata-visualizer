/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

export const fontFamilyTokens = {
  default: 'var(--mv-font-family)',
  mono: 'var(--mv-font-family-mono)',
} as const;

export const fontSizeTokens = {
  xs: 'var(--mv-font-size-xs)',
  sm: 'var(--mv-font-size-sm)',
  base: 'var(--mv-font-size-base)',
  lg: 'var(--mv-font-size-lg)',
  xl: 'var(--mv-font-size-xl)',
  '2xl': 'var(--mv-font-size-2xl)',
  '3xl': 'var(--mv-font-size-3xl)',
} as const;

export const fontWeightTokens = {
  normal: 'var(--mv-font-weight-normal)',
  medium: 'var(--mv-font-weight-medium)',
  semibold: 'var(--mv-font-weight-semibold)',
  bold: 'var(--mv-font-weight-bold)',
} as const;

export const lineHeightTokens = {
  tight: 'var(--mv-line-height-tight)',
  normal: 'var(--mv-line-height-normal)',
  relaxed: 'var(--mv-line-height-relaxed)',
} as const;
