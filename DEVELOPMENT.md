# Development Guide

This document provides guidance on development workflows, automation tools, and best practices for the Salesforce Metadata Visualizer extension.

## 🚀 Quick Start

### Prerequisites

- **Node.js** 18.x or higher
- **npm** 9.x or higher
- **VS Code** 1.86.0 or higher (for extension development)

### Installation

#### 1. Clone the Repository

```bash
git clone https://github.com/forcedotcom/salesforce-metadata-visualizer.git
cd salesforce-metadata-visualizer
```

#### 2. Clone the Plugins Repository (Required)

The extension requires the plugins repository as a sibling directory:

```bash
cd ..
git clone https://github.com/forcedotcom/salesforce-metadata-plugins.git
cd salesforce-metadata-visualizer
```

#### 3. Install Dependencies

```bash
npm install
```

This installs dependencies for all packages in the monorepo.

#### 4. Build All Packages (Correct Order)

**Important:** Build in the correct dependency order:

```bash
# Step 1: Build SDK (core-sdk)
npm run build:core-sdk

# Step 2: Build Plugins (requires SDK)
cd ../salesforce-metadata-plugins
npm install
npm run build
cd ../salesforce-metadata-visualizer

# Step 3: Build Framework (requires SDK)
npm run build:framework

# Step 4: Build Extension (requires Framework)
npm run build:visualizer
```

Or build everything at once (the workspace build handles dependencies):

```bash
npm run build
```

### 📦 Using the VS Code Extension

#### Development Mode

```bash
# Open in VS Code
code .

# Press F5 to launch Extension Development Host
```

## 💻 Development

### ⚠️ Important: Build Order

The packages have dependencies that require building in a specific order:

1. **SDK (core-sdk)** - Foundation package, no dependencies
2. **Plugins** - Depends on SDK
3. **Framework** - Depends on SDK
4. **Extension** - Depends on Framework (and uses Plugins)

**Correct build sequence:**

```bash
# 1. Build SDK
npm run build:core-sdk

# 2. Build Plugins (in sibling directory)
cd ../salesforce-metadata-plugins
npm install
npm run build
cd ../salesforce-metadata-visualizer

# 3. Build Framework
npm run build:framework

# 4. Build Extension
npm run build:visualizer
```

**Or use the automated build** (handles dependencies):

```bash
npm run build
```

### Project Scripts

```bash
# Install dependencies (all packages)
npm install

# Build all packages (in correct order)
npm run build
npm run build:core-sdk      # Build SDK only
npm run build:framework     # Build framework only
npm run build:visualizer    # Build extension only

# Watch mode (auto-rebuild)
npm run watch

# Run tests
npm run test
npm run test:framework
npm run test:visualizer

# Lint & format
npm run lint
npm run lint:fix

# Clean build artifacts
npm run clean

# Package extension as VSIX
npm run package:visualizer
```

### Development Workflow

1. **Make changes** to framework or extension code
2. **Build**: `npm run build` (or run watch mode)
3. **Test**: Press `F5` in VS Code to launch Extension Development Host
4. **Reload**: Press `Cmd+R` / `Ctrl+R` in Extension Development Host to reload
5. **Debug**: Use VS Code's built-in debugger with breakpoints

### Adding New Metadata Types

The plugin architecture makes it easy to add support for new metadata types:

1. **Create a new plugin** in `salesforce-metadata-plugins/src/plugins/<type>/`
2. **Implement the interfaces**:
   - `IMetadataParser` - Parse XML metadata
   - `IMetadataRenderer` - Generate HTML visualization
   - `IMetadataVisualizer` - Combine parser + renderer
3. **Register the plugin** in the plugins package `src/index.ts`
4. **Rebuild plugins** and test with sample metadata files

## 🧪 Testing

### Unit Tests

```bash
# Run all tests
npm run test

# Run tests with coverage
npm run test:coverage

# Run tests in watch mode
npm run test:watch
```

### Integration Tests

```bash
# Launch Extension Development Host
# Open test fixtures in _test-data-backup/
# Verify visualizations appear correctly
```

## 🐛 Troubleshooting

### Common Issues

**Extension not activating:**

- Check VS Code version (must be 1.86.0+)
- Reload window: `Cmd+Shift+P` → "Reload Window"
- Check output panel: View → Output → Salesforce Metadata Visualizer

**Visualization not showing:**

- Ensure file matches pattern: `*-meta.xml`
- Check for XML parsing errors in Developer Tools console
- Verify plugins are installed: Run "List Visualizer Plugins" command

**Build errors:**

- Clear node_modules: `rm -rf node_modules && npm install`
- Rebuild: `npm run clean && npm run build`

---

## Development Automation & Tools

### Automation & Best Practices

To ensure code quality and consistency, this repository employs several automated checks:

- **Commit Messages**: Must follow [Conventional Commits](https://www.conventionalcommits.org/) (e.g., `feat(core): add new mode`, `fix: resolve crash`).
- **Pre-commit**: Automatically runs `eslint --fix` and `prettier --write` on staged files.
- **Pre-push**: Automatically runs tests to prevent broken code from being pushed.

### Available npm Scripts

```bash
# Compilation
npm run compile        # Compile TypeScript and webpack
npm run watch          # Watch mode for development
npm run package        # Create production build

# Testing
npm run test:unit      # Run Jest unit tests with coverage
npm run test           # Prints how to run tests (unit tests run from the repo root)

# Code Quality
npm run lint           # Run ESLint on source files
npm run lint:fix       # Auto-fix linting issues
npm run format         # Format code with Prettier
npm run format:check   # Check code formatting
npm run typecheck      # Run TypeScript type checking

# Verification
npm run verify         # Run lint + typecheck + compile (pre-commit check)
```

### Linting (ESLint)

The project uses **ESLint 9** with flat config system, TypeScript support, and Prettier integration.

**Configuration:** `eslint.config.js` (ESLint 9 flat config format)

**Run linting:**

```bash
npm run lint          # Check for issues
npm run lint:fix      # Auto-fix issues
```

**Common rules:**

- `no-console`: Allowed (useful for debugging)
- `no-debugger`: Error (remove before committing)
- `@typescript-eslint/no-explicit-any`: Warning (try to avoid)
- `prefer-const`: Error (use const when possible)
- `eqeqeq`: Error (always use === and !==)
- `header/header`: Error (enforces copyright headers on all files)

### Code Formatting (Prettier)

Prettier is configured to automatically format code consistently.

**Configuration:** `.prettierrc.json`

**Run formatting:**

```bash
npm run format        # Format all files
npm run format:check  # Check if files are formatted
```

### Pre-commit Hooks (lint-staged)

**Configuration:** `lint-staged.config.js`

Automatically runs before each commit:

1. ESLint with auto-fix on TypeScript files
2. Prettier formatting on TypeScript, JSON, and Markdown files

**Manual execution:**

```bash
npx lint-staged
```

### Pre-push Hooks

**Configuration:** `.husky/pre-push`

Automatically runs before each push:

1. Unit tests with `--bail` flag (stops on first failure)

This ensures code quality before pushing to remote. To skip (use sparingly):

```bash
git push --no-verify
```

---

## Running Tests

### Unit Tests (Jest)

Unit tests use Jest and run in a Node.js environment with VSCode API mocked.

**Configuration:** `jest.config.js` (root); package-level `jest.config.js` in framework and visualizer-vscode-ext

**Run tests:**

```bash
npm run test:unit              # Run tests with coverage
npm run test:unit -- --watch   # Watch mode
```

**Coverage reports:**

- Terminal: Summary after test run
- HTML: `coverage/index.html`
- LCOV: `coverage/lcov.info`

### E2E Tests (Playwright)

End-to-end tests live in `packages/e2e/`. The VS Code lane runs the extension in a real VS Code
with the real `salesforcedx-vscode-core`. Playwright's `_electron` drives it.
`@vscode/test-electron` only downloads VS Code and installs extensions.

**Run tests:**

```bash
npm run build:core-sdk && npm run build:framework && npm run build:visualizer   # build the extension
npm run test:e2e:vscode                                                         # opens a real VS Code window
```

**Visible locally, invisible in CI.** On your machine a real VS Code window opens, and only
when you run `npm run test:e2e:vscode` by name. It never runs from `npm test`, `npm run verify`,
git hooks or a bare `playwright test`. CI runs it under `xvfb-run` (a virtual display), so no
window shows there. Each run uses temp profile and extensions dirs, and closes VS Code even
after a failure. On macOS the window may take focus while a spec runs.

To test a packaged VSIX instead of the source build:

```bash
npm run package:visualizer
E2E_VSIX=$PWD/packages/visualizer-vscode-ext/salesforcedx-metadata-visualizer-vscode-<version>.vsix npm run test:e2e:vscode
```

The web lane is `npm run test:e2e:web`. See `packages/e2e/README.md` and `packages/e2e/vscode/README.md`.

**Adding new VS Code E2E tests:**

1. Add `packages/e2e/vscode/specs/<name>.e2e.ts`.
2. Import `test` and `expect` from `../helpers/vscode-test.js`. Use `page`, `probe` and `workspace`.
3. Use `probe.execute(command, args)` for commands, `probe.setConfig` for settings. Both are undone after the test.
4. Loop over `PLUGIN_CASES` when a test should cover every plugin.

---

## Code Quality

### Type Checking

TypeScript strict mode is enabled. Always run type checking before committing:

```bash
npm run typecheck
```

**Configuration:** `tsconfig.json`

### Before Committing

Run the verification script to ensure all checks pass:

```bash
npm run verify
```

This runs:

1. ESLint (linting)
2. TypeScript compiler (type checking)
3. Webpack (compilation)

---

## Troubleshooting

### Common Issues

**1. ESLint errors after pulling latest changes:**

```bash
npm run lint:fix
```

**2. Type errors:**

```bash
npm run typecheck
# Review errors and fix them
```

**3. Test failures:**

```bash
# Run tests in watch mode to debug
npm run test:unit -- --watch

# Run specific test file
npm run test:unit -- src/framework/__tests__/PluginManager.test.ts
```

**4. Build errors:**

```bash
# Clean and rebuild
rm -rf out node_modules package-lock.json
npm install
npm run compile
```
