# Metadata Visualizer Design System

The Metadata Visualizer Design System provides consistent, VSCode theme-aware styling for all metadata plugins. It uses CSS variables that automatically update when the VSCode theme changes, ensuring a cohesive visual experience.

## The 3 Golden Rules

1. **NO Hardcoded Hex Codes**: Never use `#ffffff`, `#000000`, or `rgb(...)` for UI elements. Always use `var(--vscode-...)` or `var(--mv-...)`.
2. **Respect High Contrast**: Borders often disappear in High Contrast mode. You **must** implement the outline fallback using `--mv-hc-border`.
3. **Dynamic Graph Colors**: If your visualization library (e.g., Mermaid, ReactFlow, D3) requires JS strings for colors, do not hardcode them. Use `resolveTokens()` to read computed CSS variable values at runtime.

## Features

- **VSCode Theme Integration**: Automatically adapts to VSCode's active theme (Light, Dark, and High Contrast)
- **Semantic Token System**: Framework API for consistent metadata visualization
- **No JavaScript Required**: Pure CSS solution with no runtime dependencies
- **Utility Classes**: Ready-to-use classes for common patterns
- **Component System**: Base styles for common UI components
- **Accessibility First**: Built-in High Contrast mode support

## Token System Philosophy

The design system provides two complementary approaches to styling:

### 1. **Semantic Tokens** (Recommended for Metadata Visualizations)

A contract-based system specifically designed for metadata visualizations:

- **Native VS Code Integration**: Ensures visualizations look native to VS Code
- **Theme Consistency**: Automatic support for Light, Dark, and High Contrast themes
- **Clear Categorization**: The "Four Pillars" (Data, Logic, UI, System) provide semantic meaning
- **Consistent Node Styling**: Standardized appearance for entity cards and connections

### 2. **General Purpose Tokens**

Flexible tokens for general UI components and custom styling needs:

- **Backgrounds, Text, Borders**: Standard UI element styling
- **Interactive Elements**: Buttons, links, focus states
- **Status Colors**: Error, warning, success, info indicators
- **Accent Colors**: Cyan, yellow for highlights and emphasis

**Both approaches are fully supported.** Choose semantic tokens for metadata-specific visualizations, and general purpose tokens for other UI needs. You can mix and match as needed.

### The Token Hierarchy

```
┌─────────────────────────────────────────────────────────┐
│ 1. Canvas & Shell (Platform-Controlled)                 │
│    - Canvas background, grid, minimap                   │
│    - Panel backgrounds, borders, shadows                │
└─────────────────────────────────────────────────────────┘
                          ↓
┌─────────────────────────────────────────────────────────┐
│ 2. Node Contract (All Teams Must Use)                   │
│    - Base node styling (bg, border, hover, selected)    │
│    - Node content (primary/secondary text)              │
│    - Edge connections (neutral, active)                 │
└─────────────────────────────────────────────────────────┘
                          ↓
┌─────────────────────────────────────────────────────────┐
│ 3. Semantic Variants (Team Mapping Required)            │
│    A. Four Pillars: Data, Logic, UI, System             │
│    B. State Indicators: Positive, Negative, etc.        │
└─────────────────────────────────────────────────────────┘
                          ↓
┌─────────────────────────────────────────────────────────┐
│ 4. Internal Components (Within Nodes)                   │
│    - Markers, separators, regions                       │
└─────────────────────────────────────────────────────────┘
                          ↓
┌─────────────────────────────────────────────────────────┐
│ 5. Accessibility (Platform-Enforced)                    │
│    - High Contrast borders and selection                │
└─────────────────────────────────────────────────────────┘
```

## Getting Started

### 1. Import Platform Styles

Add the following import to your main plugin entry file (e.g., `main.tsx`):

```typescript
import '@platform-styles.css';
```

**Important**: This virtual import provides platform-specific styling (VSCode, IntelliJ, etc.) that adapts automatically to your runtime environment. The VSCode extension or other platforms will inject the appropriate styles for their theme system.

**Note**: This replaces the old generic `@import` approach and ensures your plugin gets platform-optimized styling.

### 2. Use Design Tokens

Replace hardcoded colors with semantic tokens:

```css
/* Before */
.my-component {
  background: #1e1e1e;
  color: #cccccc;
  border: 1px solid #454545;
}

/* After */
.my-component {
  background: var(--mv-bg-primary);
  color: var(--mv-text-primary);
  border: 1px solid var(--mv-border-default);
}
```

## Design Tokens

The design system follows a **Semantic Token System** that ensures all visualizations look native to VS Code. Tokens are organized into five categories:

### 1. Canvas & Shell (Global Environment)

_The immutable stage. These tokens ensure every visualization looks native to VS Code._

#### Canvas Tokens

- `--mv-canvas-bg`: The infinite workspace background (maps to `editor.background`)
- `--mv-canvas-grid`: Mandatory grid reference for consistency (maps to `editorRuler.foreground`)
- `--mv-minimap-bg`: Viewport context (maps to `minimap.background`)

#### Panel/Chrome Tokens

- `--mv-panel-bg`: Background for ALL property panels/inspectors (maps to `editorWidget.background`)
- `--mv-panel-border`: Standard border for floating UI (maps to `widget.border`)
- `--mv-panel-shadow`: Standard elevation depth (maps to `widget.shadow`)

### 2. Core Entities (The "Node Contract")

_All teams must derive their nodes from these base tokens. This ensures all cards have the same elevation, padding, and interactive behavior._

#### Node Base Tokens

- `--mv-node-bg`: Base surface - the background of any entity card
- `--mv-node-border`: Base stroke - the boundary of the card
- `--mv-node-bg-hover`: Interaction - mouse-over state
- `--mv-node-bg-selected`: State - the currently inspected item
- `--mv-node-fg`: Content - primary text (Header/Title)
- `--mv-node-fg-secondary`: Meta - secondary text (Types, API Names)

#### Connection Tokens

- `--mv-edge-neutral`: Default - standard structural relationships
- `--mv-edge-active`: Interaction - highlighted/traced path

### 3. Semantic Variants (The Framework API)

_This is the API exposed to metadata teams. They must map their specific metadata concepts to these categories._

#### A. Functional Accents (The "Four Pillars")

Every metadata type must categorize itself into one of these four families:

- `--mv-accent-data`: **Persistence** - Anything related to DB, Storage, or Schema
  - Examples: SObjects, Fields, Custom Settings, Big Objects
  - Maps to `charts.purple`

- `--mv-accent-logic`: **Processing** - Anything that executes code or logic
  - Examples: Apex, Flow, Triggers, Einstein Bots
  - Maps to `charts.blue`

- `--mv-accent-ui`: **Presentation** - Anything visible to the end-user
  - Examples: Flexipages, LWC, Layouts, Tabs, Apps
  - Maps to `charts.yellow`

- `--mv-accent-system`: **Configuration** - Security, Settings, or Meta-config
  - Examples: Profiles, Permission Sets, Connected Apps
  - Maps to `charts.orange`

#### B. State Indicators (Universal Status)

Teams must use these tokens to indicate state. Custom "Red" or "Green" is forbidden.

- `--mv-status-positive`: Valid, Active, Granted, Success, Start (maps to `charts.green`)
- `--mv-status-negative`: Invalid, Error, Blocked, Denied, Stop (maps to `charts.red`)
- `--mv-status-warning`: Deprecated, Draft, Inactive, Decision (maps to `charts.orange`)
- `--mv-status-info`: Reference, Annotation, Note (maps to `charts.blue`)
- `--mv-status-neutral`: Inactive, Null, Skipped, Unknown, Deactivated (maps to `disabledForeground`)

### 4. Internal Component Tokens

_Standardized internal elements for within the nodes._

- `--mv-marker-primary`: Key Icons (PK), Primary Actions
- `--mv-marker-muted`: Ghost text, Hidden elements
- `--mv-separator`: Dividers between node sections
- `--mv-region-zone`: (Low Opacity) Drop targets or grouping zones

### 5. Accessibility (High Contrast)

_The Platform Team enforces these overrides. Metadata teams do not need to implement this; the Framework handles it._

- `--mv-hc-border`: Safety Net - replaces subtle borders with stark lines in HC Mode
- `--mv-hc-selection`: Focus - replaces color-based selection with border-based selection

### General Purpose Tokens

The following tokens provide general-purpose styling options that can be used alongside the semantic tokens:

#### Background Colors

- `--mv-bg-primary`: Main background (maps to VSCode editor background)
- `--mv-bg-secondary`: Secondary background (sidebar background)
- `--mv-bg-elevated`: Elevated surfaces (dropdowns, modals)
- `--mv-bg-surface`: Card/panel backgrounds
- `--mv-bg-surface-hover`: Hover state for surfaces
- `--mv-bg-input`: Input field backgrounds

#### Text Colors

- `--mv-text-primary`: Primary text color
- `--mv-text-secondary`: Secondary text color (muted)
- `--mv-text-muted`: Disabled/placeholder text
- `--mv-text-inverse`: Inverse text (white on dark, dark on light)

#### Interactive Colors

- `--mv-interactive-primary`: Primary interactive elements (links, buttons)
- `--mv-interactive-primary-hover`: Hover state for interactive elements
- `--mv-interactive-focus`: Focus indicators
- `--mv-interactive-focus-border`: Focus border color

#### Border Colors

- `--mv-border-default`: Default border color
- `--mv-border-hover`: Border color for hover states
- `--mv-border-input`: Input field borders
- `--mv-border-focus`: Focus border color

### Typography Tokens

#### Font Families

- `--mv-font-family`: Default font family (inherits from VSCode)
- `--mv-font-family-mono`: Monospace font family

#### Font Sizes

- `--mv-font-size-xs`: 0.75rem (12px)
- `--mv-font-size-sm`: 0.875rem (14px)
- `--mv-font-size-base`: 1rem (16px)
- `--mv-font-size-lg`: 1.125rem (18px)
- `--mv-font-size-xl`: 1.25rem (20px)
- `--mv-font-size-2xl`: 1.5rem (24px)

#### Font Weights

- `--mv-font-weight-normal`: 400
- `--mv-font-weight-medium`: 500
- `--mv-font-weight-semibold`: 600
- `--mv-font-weight-bold`: 700

#### Line Heights

- `--mv-line-height-tight`: 1.25
- `--mv-line-height-normal`: 1.5
- `--mv-line-height-relaxed`: 1.75

### Spacing Tokens

- `--mv-spacing-xs`: 0.25rem (4px)
- `--mv-spacing-sm`: 0.5rem (8px)
- `--mv-spacing-md`: 1rem (16px)
- `--mv-spacing-lg`: 1.5rem (24px)
- `--mv-spacing-xl`: 2rem (32px)
- `--mv-spacing-2xl`: 3rem (48px)
- `--mv-spacing-3xl`: 4rem (64px)

### Border Radius Tokens

- `--mv-radius-none`: 0
- `--mv-radius-sm`: 0.125rem (2px)
- `--mv-radius-md`: 0.25rem (4px)
- `--mv-radius-lg`: 0.5rem (8px)
- `--mv-radius-xl`: 0.75rem (12px)
- `--mv-radius-full`: 9999px (fully rounded)

### Shadow Tokens

- `--mv-shadow-sm`: Subtle shadow
- `--mv-shadow-md`: Medium shadow
- `--mv-shadow-lg`: Large shadow
- `--mv-shadow-xl`: Extra large shadow

## Utility Classes

### Layout

- `.mv-container`: Responsive container with max-width
- `.mv-container-full`: Full-width container
- `.mv-flex`: Flexbox container
- `.mv-flex-col`: Vertical flexbox
- `.mv-grid`: CSS Grid container

### Spacing

- `.mv-p-{size}`: Padding (xs, sm, md, lg)
- `.mv-px-{size}`: Horizontal padding
- `.mv-py-{size}`: Vertical padding
- `.mv-mb-{size}`: Margin bottom
- `.mv-mt-{size}`: Margin top
- `.mv-gap-{size}`: Gap for flex/grid containers

### Typography

- `.mv-text-{size}`: Font sizes (xs, sm, base, lg, xl, 2xl)
- `.mv-font-{weight}`: Font weights (medium, semibold, bold)
- `.mv-text-{color}`: Text colors (primary, secondary, muted, error, warning, success, info)
- `.mv-text-center`: Center align text

## Component Classes

### Cards

```css
.mv-card {
  /* Basic card styling */
}

.mv-card-elevated {
  /* Elevated card with larger shadow */
}
```

### Buttons

```css
.mv-button {
  /* Base button styling */
}

.mv-button-primary {
  /* Primary button variant */
}

.mv-button-secondary {
  /* Secondary button variant */
}

.mv-button-outline {
  /* Outlined button variant */
}

.mv-button-sm {
  /* Small button size */
}
```

### Badges

```css
.mv-badge {
  /* Base badge styling */
}

.mv-badge-primary {
  /* Primary badge variant */
}

.mv-badge-error {
  /* Error badge variant */
}

.mv-badge-warning {
  /* Warning badge variant */
}

.mv-badge-success {
  /* Success badge variant */
}
```

## JavaScript/TypeScript Integration

You can also use the design tokens in JavaScript:

```typescript
import {
  colorTokens,
  spacingTokens,
  fontSizeTokens,
  resolveTokens,
} from '@salesforce/metadata-core-sdk/design-system';

// Use token names directly in CSS-in-JS
const myStyle = {
  backgroundColor: colorTokens.canvas.bg, // Returns '--mv-canvas-bg'
  padding: spacingTokens.md, // Returns 'var(--mv-spacing-md)'
  fontSize: fontSizeTokens.lg, // Returns 'var(--mv-font-size-lg)'
};

// For visualization libraries that need actual computed color values
// Use resolveTokens() to convert token names to actual values
const resolvedColors = resolveTokens(colorTokens);

// Example: Mermaid diagram configuration
const mermaidConfig = {
  theme: 'base',
  themeVariables: {
    primaryColor: resolvedColors.functionalAccents.data, // Actual color value
    primaryBorderColor: resolvedColors.node.border, // Actual color value
    lineColor: resolvedColors.edge.neutral, // Actual color value
  },
};

// Or resolve specific token groups
const resolvedAccents = resolveTokens(colorTokens.functionalAccents);
// Now you can use: resolvedAccents.data, resolvedAccents.logic, etc.
```

## Migration Guide

### Migrating from Legacy Import System

If you're upgrading from the old design system import:

#### Before (Legacy)

```css
/* style.css */
@import '@salesforce/metadata-core-sdk/design-system/styles';
```

#### After (New Platform-Aware System)

```typescript
// main.tsx or main.js
import '@platform-styles.css';
```

**Benefits of the new system:**

- ✅ **Platform-specific styling**: Gets VSCode-optimized CSS in VSCode, IntelliJ-optimized CSS in IntelliJ, etc.
- ✅ **Better theme integration**: Automatically matches the platform's native theme system
- ✅ **No build configuration**: Works out-of-the-box with Vite and other modern bundlers
- ✅ **Smaller bundles**: Only includes the CSS needed for your target platform

### Replacing Hardcoded Colors

1. **Background gradients**: Replace with solid colors from the design system

```css
/* Before */
background: linear-gradient(135deg, #1a1a2e 0%, #16213e 50%, #0f3460 100%);

/* After */
background: var(--mv-canvas-bg);
```

2. **Text colors**: Use semantic color tokens

```css
/* Before */
color: #e0e0e0;

/* After */
color: var(--mv-node-fg);
```

3. **Accent colors**: Map to the Four Pillars

```css
/* Before - Generic accent */
color: #22d3ee;

/* After - Semantic mapping */
/* For data/schema elements */
color: var(--mv-accent-data);

/* For logic/processing elements */
color: var(--mv-accent-logic);

/* For UI/presentation elements */
color: var(--mv-accent-ui);

/* For system/config elements */
color: var(--mv-accent-system);
```

4. **Status colors**: Use state indicators

```css
/* Before */
.error {
  color: #ff0000;
}
.success {
  color: #00ff00;
}

/* After */
.error {
  color: var(--mv-status-negative);
}
.success {
  color: var(--mv-status-positive);
}
```

5. **High Contrast support**: Always add HC border fallback

```css
/* Correct pattern for nodes/cards */
.my-node {
  background: var(--mv-node-bg);
  border: 1px solid var(--mv-node-border);
  /* High Contrast fallback */
  outline: 1px solid var(--mv-hc-border);
  outline-offset: -1px;
}
```

### Using Spacing Consistently

```css
/* Before */
padding: 20px 24px;
margin-bottom: 15px;

/* After */
padding: var(--mv-spacing-lg) var(--mv-spacing-xl);
margin-bottom: var(--mv-spacing-md);
```

### Responsive Design

The design system includes responsive utilities:

```css
@media (max-width: 768px) {
  .mv-container {
    padding: var(--mv-spacing-md);
  }

  .mv-grid-cols-2,
  .mv-grid-cols-3,
  .mv-grid-cols-4 {
    grid-template-columns: 1fr;
  }
}
```

## Best Practices

1. **Always use semantic tokens**: Choose tokens based on purpose, not appearance
2. **Map to the Four Pillars**: Categorize your metadata type into Data, Logic, UI, or System
3. **Use state indicators**: Never create custom status colors - use the provided state tokens
4. **Prefer utility classes**: Use utility classes for common patterns
5. **Be consistent**: Stick to the design system values for spacing and typography
6. **Test all themes**: Verify your components work in Light, Dark, **and High Contrast** VSCode themes
7. **Avoid hardcoded values**: Let the design system handle all color and spacing values
8. **Resolve tokens at runtime**: For visualization libraries, use `resolveTokens()` to convert token names to actual computed values

## How to Categorize Your Metadata Type

When building a new metadata visualizer, you must map your metadata type to one of the **Four Pillars**:

### Decision Tree

```
Is your metadata type related to...

├─ Data Storage/Schema?
│  └─ Use --mv-accent-data (Purple)
│     Examples: SObjects, Custom Fields, Custom Settings, Big Objects,
│                External Objects, Platform Events
│
├─ Code Execution/Logic?
│  └─ Use --mv-accent-logic (Blue)
│     Examples: Apex Classes, Triggers, Flows, Process Builder,
│                Workflow Rules, Einstein Bots, Functions
│
├─ User Interface/Presentation?
│  └─ Use --mv-accent-ui (Yellow)
│     Examples: Flexipages, Lightning Web Components, Aura Components,
│                Page Layouts, Record Types, Tabs, Apps, Themes
│
└─ System Configuration/Security?
   └─ Use --mv-accent-system (Orange)
      Examples: Permission Sets, Profiles, Roles, Sharing Rules,
                 Connected Apps, Auth Providers, Custom Metadata Types
```

### Example: Object Visualizer

```css
/* Object definition nodes use Data accent (purple) */
.object-node {
  background: var(--mv-node-bg);
  border-left: 4px solid var(--mv-accent-data);
}

/* Fields also use Data accent */
.field-item {
  color: var(--mv-accent-data);
}

/* Required fields use positive state */
.field-required {
  color: var(--mv-status-positive);
}

/* Deprecated fields use warning state */
.field-deprecated {
  color: var(--mv-status-warning);
}
```

### Example: Flow Visualizer

```typescript
import { colorTokens, resolveTokens } from '@salesforce/metadata-core-sdk/design-system';

// Resolve tokens to actual color values for Mermaid
const colors = resolveTokens(colorTokens);

// Flow nodes use Logic accent (blue)
const mermaidConfig = {
  themeVariables: {
    primaryColor: colors.node.bg,
    primaryBorderColor: colors.functionalAccents.logic,
    // Decision nodes use warning state (orange)
    decisionColor: colors.stateIndicators.warning,
    // Start nodes use positive state (green)
    startColor: colors.stateIndicators.positive,
  },
};
```

## QA Checklist

Before merging any visualization changes, verify the following:

- [ ] **Light Theme**: Does the card stand out against the background?
- [ ] **Dark Theme**: Are the shadows subtle but visible?
- [ ] **High Contrast Theme**: Are the borders visible? (If not, `--mv-hc-border` is missing)
- [ ] **Theme Switching**: Does the graph update colors immediately when toggling themes?
- [ ] **No Hardcoded Colors**: Are all colors using `var(--mv-*)` or `var(--vscode-*)`?
- [ ] **Semantic Mapping**: Is your metadata type correctly mapped to one of the Four Pillars?
- [ ] **State Indicators**: Are you using the standard state tokens (not custom colors)?
- [ ] **Runtime Token Resolution**: If using a graph library, are colors resolved at runtime with `resolveTokens()`?

## VSCode Theme Integration

The design system automatically maps to VSCode theme tokens:

```css
:root {
  --mv-bg-primary: var(--vscode-editor-background, #1e1e1e);
  --mv-text-primary: var(--vscode-editor-foreground, #cccccc);
  --mv-border-default: var(--vscode-panel-border, #454545);
}
```

When VSCode's theme changes, all design tokens update automatically without requiring JavaScript listeners or manual updates.

## Third-Party Plugin Usage

For external plugin developers:

### 1. Install the Core SDK

```bash
npm install @salesforce/metadata-core-sdk
```

### 2. Import Platform Styles and Tokens

```typescript
// In your main plugin entry file (e.g., main.tsx)
import '@platform-styles.css';

// Import design tokens for JavaScript/TypeScript usage
import { colorTokens, spacingTokens } from '@salesforce/metadata-core-sdk/design-system';
```

**Note**: The `@platform-styles.css` import is a virtual module that will be resolved by the platform's build system to provide appropriate platform-specific styling.

### 3. Use the Tokens

```css
.my-plugin-component {
  background: var(--mv-bg-surface);
  color: var(--mv-text-primary);
  padding: var(--mv-spacing-md);
  border-radius: var(--mv-radius-lg);
}
```

## Troubleshooting

### Virtual Module Issues

If you encounter issues with `@platform-styles.css` import:

1. Ensure your build system supports virtual modules (Vite does by default)
2. Verify the platform-styles virtual module plugin is configured correctly
3. Check that the platform's extension/build system provides the virtual module

### Legacy Import Issues

If migrating from the old `@import '@salesforce/metadata-core-sdk/design-system/styles'` approach:

1. Remove the CSS `@import` statement
2. Add `import '@platform-styles.css';` to your TypeScript/JavaScript entry file
3. Ensure the `@salesforce/metadata-core-sdk` package is still installed for design token exports

### Theme Not Updating

If colors don't update with VSCode themes, check that you're using CSS variables (`var(--mv-*)`) instead of hardcoded values.

## Package Distribution

The design system is distributed as part of the `@salesforce/metadata-core-sdk` package:

- **Platform CSS**: Provided via `@platform-styles.css` virtual module (platform-specific)
- **Design Tokens**: Available at `@salesforce/metadata-core-sdk/design-system` (TypeScript/JavaScript exports)
- **CSS Chunks**: Platform-specific CSS files built in `chunks/` directory (vscode.min.css, default.min.css, etc.)
- **Version**: Synchronized with core SDK releases

**Note**: The design system no longer provides a single generic CSS file. Instead, it uses a platform-aware system that delivers the correct styling for each runtime environment (VSCode, IntelliJ, etc.).

## Contributing

When adding new design tokens:

1. Add the token to `vscode-design-system.css`
2. Map it to appropriate VSCode theme variables
3. Add it to the TypeScript token exports
4. Update this documentation
5. Test with both light and dark themes
6. Build and publish the core SDK package

## Support

For questions or issues with the design system, please refer to the main project documentation or create an issue in the repository.
