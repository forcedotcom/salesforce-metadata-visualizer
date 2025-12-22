# Metadata Visualizer Design System

The Metadata Visualizer Design System provides consistent, VSCode theme-aware styling for all metadata plugins. It uses CSS variables that automatically update when the VSCode theme changes, ensuring a cohesive visual experience.

## Features

- **VSCode Theme Integration**: Automatically adapts to VSCode's active theme
- **Semantic Tokens**: Meaningful variable names that reflect purpose, not appearance
- **No JavaScript Required**: Pure CSS solution with no runtime dependencies
- **Utility Classes**: Ready-to-use classes for common patterns
- **Component System**: Base styles for common UI components

## Getting Started

### 1. Import the Design System

Add the following import to the top of your CSS files:

```css
@import '@salesforce/metadata-core-sdk/design-system/styles';
```

**Note**: This import works for both internal plugins and third-party plugins that have the core SDK as a dependency.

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

### Color Tokens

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

#### Status Colors

- `--mv-status-error`: Error messages and indicators
- `--mv-status-warning`: Warning messages and indicators
- `--mv-status-success`: Success messages and indicators
- `--mv-status-info`: Info messages and indicators

#### Accent Colors

- `--mv-accent-cyan`: Primary accent color (cyan/teal)
- `--mv-accent-cyan-light`: Light variant of cyan
- `--mv-accent-yellow`: Secondary accent color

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
} from '@salesforce/metadata-core-sdk/design-system';

// Use in inline styles
const myStyle = {
  backgroundColor: colorTokens.backgrounds.primary,
  padding: spacingTokens.md,
  fontSize: fontSizeTokens.lg,
};
```

## Migration Guide

### Replacing Hardcoded Colors

1. **Background gradients**: Replace with solid colors from the design system

```css
/* Before */
background: linear-gradient(135deg, #1a1a2e 0%, #16213e 50%, #0f3460 100%);

/* After */
background: var(--mv-bg-primary);
```

2. **Text colors**: Use semantic color tokens

```css
/* Before */
color: #e0e0e0;

/* After */
color: var(--mv-text-primary);
```

3. **Accent colors**: Use design system accent colors

```css
/* Before */
color: #22d3ee;

/* After */
color: var(--mv-accent-cyan);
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
2. **Prefer utility classes**: Use utility classes for common patterns
3. **Be consistent**: Stick to the design system values for spacing and typography
4. **Test themes**: Verify your components work in both light and dark VSCode themes
5. **Avoid hardcoded values**: Let the design system handle all color and spacing values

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

### 2. Import the Design System

```css
/* In your CSS files */
@import '@salesforce/metadata-core-sdk/design-system/styles';
```

```typescript
// In your TypeScript files
import { colorTokens, spacingTokens } from '@salesforce/metadata-core-sdk/design-system';
```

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

### Import Path Issues

If you encounter import path issues, ensure you have the `@salesforce/metadata-core-sdk` package installed:

```bash
npm install @salesforce/metadata-core-sdk
```

### Build Issues

Ensure your build configuration can resolve CSS imports from node_modules. Vite and most modern bundlers support this by default.

### Theme Not Updating

If colors don't update with VSCode themes, check that you're using CSS variables (`var(--mv-*)`) instead of hardcoded values.

## Package Distribution

The design system is distributed as part of the `@salesforce/metadata-core-sdk` package:

- **CSS Files**: Available at `@salesforce/metadata-core-sdk/design-system/styles`
- **TypeScript Tokens**: Available at `@salesforce/metadata-core-sdk/design-system`
- **Version**: Synchronized with core SDK releases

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
