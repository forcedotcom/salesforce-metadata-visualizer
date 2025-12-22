/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

export const colorTokens = {
  // Background colors
  backgrounds: {
    primary: '--mv-bg-primary',
    secondary: '--mv-bg-secondary',
    elevated: '--mv-bg-elevated',
    surface: '--mv-bg-surface',
    surfaceHover: '--mv-bg-surface-hover',
    input: '--mv-bg-input',
    overlay: '--mv-bg-overlay',
  },

  // Text colors
  text: {
    primary: '--mv-text-primary',
    secondary: '--mv-text-secondary',
    muted: '--mv-text-muted',
    inverse: '--mv-text-inverse',
  },

  // Interactive colors
  interactive: {
    primary: '--mv-interactive-primary',
    primaryHover: '--mv-interactive-primary-hover',
    secondary: '--mv-interactive-secondary',
    focus: '--mv-interactive-focus',
    focusBorder: '--mv-interactive-focus-border',
  },

  // Button colors
  button: {
    primaryBg: '--mv-button-primary-bg',
    primaryFg: '--mv-button-primary-fg',
    secondaryBg: '--mv-button-secondary-bg',
    secondaryFg: '--mv-button-secondary-fg',
  },

  // Border colors
  borders: {
    default: '--mv-border-default',
    primary: '--mv-border-primary',
    hover: '--mv-border-hover',
    input: '--mv-border-input',
    focus: '--mv-border-focus',
    dropdown: '--mv-border-dropdown',
  },

  // Status colors
  status: {
    error: '--mv-status-error',
    errorBg: '--mv-status-error-bg',
    errorBorder: '--mv-status-error-border',
    warning: '--mv-status-warning',
    warningBg: '--mv-status-warning-bg',
    warningBorder: '--mv-status-warning-border',
    success: '--mv-status-success',
    info: '--mv-status-info',
    infoBg: '--mv-status-info-bg',
    infoBorder: '--mv-status-info-border',
  },

  // Accent colors
  accents: {
    cyan: '--mv-accent-cyan',
    cyanLight: '--mv-accent-cyan-light',
    yellow: '--mv-accent-yellow',
  },

  // Shadow colors
  shadows: {
    light: '--mv-shadow-light',
    medium: '--mv-shadow-medium',
    heavy: '--mv-shadow-heavy',
    text: '--mv-shadow-text',
  },
} as const;

/**
 * CSS shadow utilities
 */
export const shadowTokens = {
  sm: '--mv-shadow-sm',
  md: '--mv-shadow-md',
  lg: '--mv-shadow-lg',
  xl: '--mv-shadow-xl',
} as const;
