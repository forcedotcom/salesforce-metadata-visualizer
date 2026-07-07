/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

export const spacingTokens = {
  xs: 'var(--mv-spacing-xs)', // 0.25rem
  sm: 'var(--mv-spacing-sm)', // 0.5rem
  md: 'var(--mv-spacing-md)', // 1rem
  lg: 'var(--mv-spacing-lg)', // 1.5rem
  xl: 'var(--mv-spacing-xl)', // 2rem
  '2xl': 'var(--mv-spacing-2xl)', // 3rem
  '3xl': 'var(--mv-spacing-3xl)', // 4rem
} as const;

export const borderRadiusTokens = {
  none: 'var(--mv-radius-none)',
  sm: 'var(--mv-radius-sm)',
  md: 'var(--mv-radius-md)',
  lg: 'var(--mv-radius-lg)',
  xl: 'var(--mv-radius-xl)',
  full: 'var(--mv-radius-full)',
} as const;
