# Development Guide

This document provides guidance on development workflows, automation tools, and best practices for the Salesforce Metadata Visualizer extension.

### Installation

```bash
# Install dependencies
npm install

# Build the extension
npm run compile

# Watch mode for development
npm run watch
```

### Development Workflow

1. Make code changes in the `src/` directory
2. The TypeScript compiler will automatically recompile (if using `npm run watch`)
3. Press `F5` in VSCode to launch the Extension Development Host
4. Test your changes in the development instance

---

## Development Automation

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
npm run test           # Run integration tests (VSCode environment)
npm run test-compile   # Compile test files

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

**Configuration:** `eslint.config.mjs` (ESLint 9 flat config format)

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

**Configuration:** `jest.config.js`

**Run tests:**

```bash
npm run test:unit              # Run tests with coverage
npm run test:unit -- --watch   # Watch mode
```

**Coverage reports:**

- Terminal: Summary after test run
- HTML: `coverage/index.html`
- LCOV: `coverage/lcov.info`

### Integration Tests (Mocha + VSCode Test Electron)

Integration tests run in a real VSCode environment.

**Run tests:**

```bash
npm run test
```

**Test location:**

- `src/test/suite/**/*.test.ts` - Integration test files
- `src/test/fixtures/` - Test fixture files
- `src/test/runTest.ts` - Test runner

**Note:** Integration tests download and launch VSCode, so they take longer to run.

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

## Current Status: POC Phase

This codebase is currently in **Proof of Concept (POC) phase**. The automation setup is intentionally lenient to allow for rapid development and experimentation.

### POC Linter Settings

**Relaxed Rules (currently WARN/OFF, not ERROR):**

- `@typescript-eslint/no-explicit-any` - Using `any` type
- `@typescript-eslint/no-floating-promises` - Unhandled promises
- `@typescript-eslint/ban-types` - Problematic types

**Disabled Safety Checks:**

- `@typescript-eslint/no-unsafe-assignment`
- `@typescript-eslint/no-unsafe-member-access`
- `@typescript-eslint/no-unsafe-call`
- `@typescript-eslint/require-await`

### POC Test Coverage

**Current state:**

- ✅ Test infrastructure is set up
- ⚠️ Tests are placeholder stubs (always pass)
- ⚠️ Coverage thresholds are commented out

---

## Moving to Production

When transitioning from POC to production-ready code, follow these steps:

### 1. Tighten Linter Rules

Update `.eslintrc.json`:

```json
{
  "rules": {
    // Change from "warn/off" to "error"
    "@typescript-eslint/no-explicit-any": "error",
    "@typescript-eslint/no-floating-promises": "error",
    "@typescript-eslint/ban-types": "error",

    // Re-enable safety checks
    "@typescript-eslint/no-unsafe-assignment": "warn",
    "@typescript-eslint/no-unsafe-member-access": "warn",
    "@typescript-eslint/no-unsafe-call": "warn",
    "@typescript-eslint/require-await": "warn"
  }
}
```

### 2. Replace Placeholder Tests

For each test file:

1. Remove `expect(true).toBe(true)` placeholders
2. Add real test cases with actual assertions
3. Test both success and error scenarios
4. Test edge cases

### 3. Enable Coverage Thresholds

Update `jest.config.js`:

```javascript
coverageThreshold: {
  global: {
    branches: 70,      // Start with 70% and increase over time
    functions: 70,
    lines: 80,
    statements: 80,
  },
},
```

### 4. Fix Type Safety Issues

- Replace all `any` types with proper types
- Add explicit return types to functions
- Handle all promise rejections
- Remove unsafe type assertions

---

## Best Practices

### 1. TypeScript Best Practices

```typescript
// ✅ Good
interface PluginConfig {
  id: string;
  enabled: boolean;
}

function getPlugin(id: string): Plugin | undefined {
  return plugins.get(id);
}

// ❌ Avoid
function getPlugin(id: any): any {
  return plugins.get(id);
}
```

### 2. Error Handling

```typescript
// ✅ Good
try {
  await loadPlugin(pluginPath);
} catch (error) {
  logger.error(`Failed to load plugin: ${pluginPath}`, error);
  throw new PluginLoadError(`Cannot load plugin from ${pluginPath}`, error);
}

// ❌ Avoid
try {
  await loadPlugin(pluginPath);
} catch (error) {
  // Silent failure
}
```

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
