# Salesforce Metadata Visualizer Design System

A unified design system for creating consistent and beautiful visualizations across all Salesforce metadata plugins. The design system automatically integrates with VS Code themes and provides a comprehensive set of CSS variables, utility classes, and component styles.

## Overview

The design system is automatically injected into all webviews by the framework, so plugin developers don't need to import or setup anything - the styles are available immediately in any plugin visualization.

## Key Features

- **VS Code Theme Integration**: Automatically adapts to user's VS Code theme (light, dark, high contrast)
- **CSS Variables**: Comprehensive set of design tokens for colors, spacing, typography, and more
- **Utility Classes**: Tailwind-inspired utility classes for rapid development
- **Component Classes**: Pre-built component styles with consistent UX patterns
- **Responsive Design**: Built-in responsive utilities and breakpoints
- **Accessibility**: WCAG-compliant colors and accessibility utilities

## Design Tokens (CSS Variables)

All design tokens use the `--viz-` prefix to avoid conflicts with other CSS.

### Colors

#### VS Code Theme Integration
```css
/* Background colors - automatically adapt to VS Code theme */
--viz-bg-primary: var(--vscode-editor-background);
--viz-bg-secondary: var(--vscode-sideBar-background);
--viz-bg-tertiary: var(--vscode-panel-background);

/* Foreground colors */
--viz-fg-primary: var(--vscode-editor-foreground);
--viz-fg-secondary: var(--vscode-descriptionForeground);
--viz-fg-muted: var(--vscode-disabledForeground);

/* Border colors */
--viz-border-primary: var(--vscode-panel-border);
--viz-border-focus: var(--vscode-focusBorder);

/* Semantic colors */
--viz-success: var(--vscode-terminal-ansiGreen);
--viz-warning: var(--vscode-editorWarning-foreground);
--viz-error: var(--vscode-errorForeground);
--viz-info: var(--vscode-editorInfo-foreground);
```

### Spacing

Based on a 4px scale for consistent spacing:

```css
--viz-space-1: 4px;    /* --viz-space-xs */
--viz-space-2: 8px;    /* --viz-space-sm */
--viz-space-3: 12px;
--viz-space-4: 16px;   /* --viz-space-md */
--viz-space-5: 20px;
--viz-space-6: 24px;   /* --viz-space-lg */
--viz-space-8: 32px;   /* --viz-space-xl */
--viz-space-10: 40px;
--viz-space-12: 48px;  /* --viz-space-2xl */
```

### Typography

```css
--viz-font-family: var(--vscode-font-family);
--viz-font-mono: var(--vscode-editor-font-family);

/* Font sizes */
--viz-font-size-xs: 11px;
--viz-font-size-sm: 12px;
--viz-font-size-base: 13px;
--viz-font-size-md: 14px;
--viz-font-size-lg: 16px;

/* Font weights */
--viz-font-weight-normal: 400;
--viz-font-weight-medium: 500;
--viz-font-weight-semibold: 600;
--viz-font-weight-bold: 700;
```

### Border Radius

```css
--viz-radius-sm: 4px;
--viz-radius-md: 6px;
--viz-radius-lg: 8px;
--viz-radius-xl: 12px;
--viz-radius-full: 9999px;
```

### Shadows

```css
--viz-shadow-sm: 0 1px 3px 0 rgba(0, 0, 0, 0.1);
--viz-shadow-md: 0 4px 6px -1px rgba(0, 0, 0, 0.1);
--viz-shadow-lg: 0 10px 15px -3px rgba(0, 0, 0, 0.1);
```

## Utility Classes

### Layout & Flexbox

```css
/* Display */
.viz-flex          /* display: flex */
.viz-block         /* display: block */
.viz-hidden        /* display: none */

/* Flex Direction */
.viz-flex-col      /* flex-direction: column */
.viz-flex-row      /* flex-direction: row */

/* Alignment */
.viz-items-center  /* align-items: center */
.viz-items-start   /* align-items: flex-start */
.viz-justify-center /* justify-content: center */
.viz-justify-between /* justify-content: space-between */

/* Flex */
.viz-flex-1        /* flex: 1 1 0% */
.viz-flex-auto     /* flex: 1 1 auto */
```

### Spacing

```css
/* Padding */
.viz-p-1, .viz-p-2, .viz-p-3, .viz-p-4, .viz-p-6, .viz-p-8
.viz-px-2, .viz-py-2  /* horizontal/vertical padding */
.viz-pt-2, .viz-pb-2, .viz-pl-2, .viz-pr-2  /* specific sides */

/* Margin */
.viz-m-1, .viz-m-2, .viz-m-3, .viz-m-4, .viz-m-6, .viz-m-8
.viz-mx-2, .viz-my-2  /* horizontal/vertical margin */
.viz-mt-2, .viz-mb-2, .viz-ml-2, .viz-mr-2  /* specific sides */
.viz-mx-auto, .viz-ml-auto, .viz-mr-auto  /* auto margins */

/* Gap */
.viz-gap-1, .viz-gap-2, .viz-gap-4, .viz-gap-6
```

### Typography

```css
/* Font Size */
.viz-text-xs, .viz-text-sm, .viz-text-base, .viz-text-lg, .viz-text-xl

/* Font Weight */
.viz-font-normal, .viz-font-medium, .viz-font-semibold, .viz-font-bold

/* Text Alignment */
.viz-text-left, .viz-text-center, .viz-text-right

/* Text Color */
.viz-text-primary    /* Primary text color */
.viz-text-secondary  /* Secondary text color */
.viz-text-muted      /* Muted text color */
.viz-text-success    /* Success color */
.viz-text-warning    /* Warning color */
.viz-text-error      /* Error color */
```

### Colors & Borders

```css
/* Background Colors */
.viz-bg-primary, .viz-bg-secondary, .viz-bg-tertiary

/* Borders */
.viz-border          /* 1px border */
.viz-border-primary  /* Primary border color */
.viz-rounded, .viz-rounded-sm, .viz-rounded-lg, .viz-rounded-full

/* Shadows */
.viz-shadow-sm, .viz-shadow, .viz-shadow-lg
```

### Convenient Layout Classes

```css
/* Stack layouts (flex column with gap) */
.viz-stack     /* flex column with medium gap */
.viz-stack-sm  /* flex column with small gap */
.viz-stack-lg  /* flex column with large gap */

/* Horizontal stack (flex row with gap) */
.viz-hstack    /* flex row with medium gap */
.viz-hstack-sm /* flex row with small gap */
.viz-hstack-lg /* flex row with large gap */
```

## Component Classes

All component classes use the `viz-` prefix for consistency.

### Cards

```html
<div class="viz-card">
  <div class="viz-card-header">
    <h3 class="viz-card-title">Card Title</h3>
    <span class="viz-badge viz-badge-primary">Status</span>
  </div>
  <div class="viz-card-content">
    Card content goes here
  </div>
</div>
```

### Buttons

```html
<!-- Button variants -->
<button class="viz-button viz-button-primary">Primary</button>
<button class="viz-button viz-button-secondary">Secondary</button>
<button class="viz-button viz-button-outline">Outline</button>
<button class="viz-button viz-button-ghost">Ghost</button>
<button class="viz-button viz-button-danger">Danger</button>

<!-- Button sizes -->
<button class="viz-button viz-button-primary viz-button-sm">Small</button>
<button class="viz-button viz-button-primary">Default</button>
<button class="viz-button viz-button-primary viz-button-lg">Large</button>
```

### Badges

```html
<span class="viz-badge viz-badge-default">Default</span>
<span class="viz-badge viz-badge-primary">Primary</span>
<span class="viz-badge viz-badge-success">Success</span>
<span class="viz-badge viz-badge-warning">Warning</span>
<span class="viz-badge viz-badge-error">Error</span>
<span class="viz-badge viz-badge-info">Info</span>
```

### Panels

```html
<div class="viz-panel">
  <div class="viz-panel-header">
    <h3 class="viz-panel-title">Panel Title</h3>
  </div>
  <div class="viz-panel-content">
    Panel content
  </div>
  <div class="viz-panel-footer">
    <button class="viz-button viz-button-primary">Action</button>
  </div>
</div>
```

### Headers

```html
<div class="viz-header">
  <div>
    <div class="viz-header-icon">🧩</div>
    <div>
      <h1 class="viz-header-title">FlexiPage Visualization</h1>
      <p class="viz-header-subtitle">AccountPage.flexipage-meta.xml</p>
    </div>
  </div>
  <div class="viz-header-controls">
    <button class="viz-button viz-button-outline">Export</button>
    <button class="viz-button viz-button-primary">Save</button>
  </div>
</div>
```

### Alerts

```html
<div class="viz-alert viz-alert-info">
  <div class="viz-alert-icon">ℹ️</div>
  <div class="viz-alert-content">
    <div class="viz-alert-title">Information</div>
    <div class="viz-alert-description">This is an informational message.</div>
  </div>
</div>

<!-- Other alert types -->
<div class="viz-alert viz-alert-success">...</div>
<div class="viz-alert viz-alert-warning">...</div>
<div class="viz-alert viz-alert-error">...</div>
```

### Form Controls

```html
<div class="viz-form-group">
  <label class="viz-form-label">Field Label</label>
  <input type="text" class="viz-form-control" placeholder="Enter value">
  <p class="viz-form-help">Helper text for this field</p>
</div>
```

### Tables

```html
<table class="viz-table">
  <thead>
    <tr>
      <th>Name</th>
      <th>Type</th>
      <th>Status</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td>Component Name</td>
      <td>Lightning Component</td>
      <td><span class="viz-badge viz-badge-success">Active</span></td>
    </tr>
  </tbody>
</table>
```

### Loading States

```html
<!-- Spinner -->
<div class="viz-spinner"></div>
<div class="viz-spinner viz-spinner-lg"></div>

<!-- Progress bar -->
<div class="viz-progress">
  <div class="viz-progress-bar" style="width: 60%;"></div>
</div>
```

### Code Blocks

```html
<!-- Inline code -->
<code class="viz-code">inline code</code>

<!-- Code block -->
<pre class="viz-code-block">
function example() {
  return 'Hello World';
}
</pre>
```

## Best Practices

### 1. Use Semantic Classes

Prefer semantic component classes over utility classes for better maintainability:

```html
<!-- Good -->
<div class="viz-card">
  <h3 class="viz-card-title">Title</h3>
</div>

<!-- Avoid (unless you need custom styling) -->
<div class="viz-bg-secondary viz-border viz-rounded-lg viz-p-4">
  <h3 class="viz-text-lg viz-font-semibold">Title</h3>
</div>
```

### 2. Consistent Spacing

Use the spacing scale consistently:

```html
<!-- Good - consistent spacing -->
<div class="viz-stack">
  <div class="viz-card">...</div>
  <div class="viz-card">...</div>
</div>

<!-- Good - custom spacing with scale -->
<div class="viz-flex viz-gap-6">
  <div>...</div>
  <div>...</div>
</div>
```

### 3. Responsive Design

Use responsive utilities when needed:

```html
<div class="viz-flex viz-flex-col viz-md:flex-row viz-gap-4">
  <div class="viz-flex-1">Content</div>
  <div class="viz-w-full viz-md:w-auto">Sidebar</div>
</div>
```

### 4. Theme Detection

Use theme-aware utilities when you need different behavior for light/dark themes:

```html
<div class="viz-light-mode-only">
  This only shows in light mode
</div>
<div class="viz-dark-mode-only">
  This only shows in dark mode
</div>
```

## Migration Guide

If you're updating an existing plugin to use the design system:

### 1. Remove Custom CSS

The design system automatically provides VS Code theme integration, so you can remove most custom CSS variables and theme-related styles.

### 2. Replace Custom Components

Replace custom card, button, and alert implementations with design system components:

```html
<!-- Before -->
<div class="custom-card" style="background: var(--vscode-editor-background); border: 1px solid #ccc;">
  <h3 style="color: var(--vscode-editor-foreground);">Title</h3>
</div>

<!-- After -->
<div class="viz-card">
  <h3 class="viz-card-title">Title</h3>
</div>
```

### 3. Update Layouts

Replace custom flexbox CSS with utility classes:

```html
<!-- Before -->
<div style="display: flex; justify-content: space-between; align-items: center; gap: 16px;">

<!-- After -->
<div class="viz-flex viz-justify-between viz-items-center viz-gap-4">
```

## Framework Integration

The design system is automatically available in all webviews through the `HtmlUtils` class:

### For Plugin Developers

Just use the classes - no imports needed! The framework automatically injects the design system CSS.

### For Framework Developers

The `HtmlUtils.injectDesignSystem()` method automatically adds the design system to any HTML content, and `HtmlUtils.createDocument()` creates complete HTML documents with the design system included.

## Examples

See the updated templates in the framework (`LoadingTemplate`, `ErrorTemplate`, `UnsupportedTemplate`) for examples of how to use the design system effectively.

## Support

For questions or suggestions about the design system, please refer to the main project documentation or open an issue in the repository.