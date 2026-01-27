/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

export const colorTokens = {
  // ===== SEMANTIC TOKEN SYSTEM =====
  // Based on Viz. & Preview Guidelines for native VS Code integration

  // 1. Canvas & Shell (Global Environment)
  canvas: {
    bg: '--mv-canvas-bg',
    grid: '--mv-canvas-grid',
    minimapBg: '--mv-minimap-bg',
  },

  panel: {
    bg: '--mv-panel-bg',
    border: '--mv-panel-border',
    shadow: '--mv-panel-shadow',
  },

  // 2. Core Entities (Node Contract)
  node: {
    bg: '--mv-node-bg',
    border: '--mv-node-border',
    bgHover: '--mv-node-bg-hover',
    bgSelected: '--mv-node-bg-selected',
    fg: '--mv-node-fg',
    fgSecondary: '--mv-node-fg-secondary',
  },

  edge: {
    neutral: '--mv-edge-neutral',
    active: '--mv-edge-active',
  },

  // 3. Semantic Variants (Framework API)

  // 3A. Functional Accents - The "Four Pillars"
  // Teams must map their metadata concepts to these four categories
  functionalAccents: {
    data: '--mv-accent-data', // Persistence: SObjects, Fields, Custom Settings
    logic: '--mv-accent-logic', // Processing: Apex, Flow, Triggers, Bots
    ui: '--mv-accent-ui', // Presentation: Flexipages, LWC, Layouts, Tabs
    system: '--mv-accent-system', // Configuration: Profiles, Perm Sets, Connected Apps
  },

  // 3B. State Indicators - Universal Status
  // Teams must use these for state indication
  stateIndicators: {
    positive: '--mv-status-positive', // Valid, Active, Granted, Success, Start
    negative: '--mv-status-negative', // Invalid, Error, Blocked, Denied, Stop
    warning: '--mv-status-warning', // Deprecated, Draft, Inactive, Decision
    info: '--mv-status-info', // Reference, Annotation, Note
    neutral: '--mv-status-neutral', // Inactive, Null, Skipped, Unknown
  },

  // 4. Internal Component Tokens
  marker: {
    primary: '--mv-marker-primary',
    muted: '--mv-marker-muted',
  },

  separator: '--mv-separator',
  regionZone: '--mv-region-zone',

  // 5. Accessibility (High Contrast)
  highContrast: {
    border: '--mv-hc-border',
    selection: '--mv-hc-selection',
  },

  // ===== GENERAL PURPOSE TOKENS =====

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
