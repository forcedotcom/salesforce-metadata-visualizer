# Development Guide - Salesforce Metadata Visualizer

This guide provides comprehensive instructions for developing, building, and publishing the Salesforce Metadata Visualizer framework and VS Code extensions.

## Overview

This workspace contains:
- **Framework Package**: `packages/framework` - Core platform-agnostic SDK
- **VS Code Extensions**: `packages/visualizer-vscode-ext`, `packages/previewer-vscode-ext`

## Dependencies

The framework serves as the foundation for all plugins and extensions:
```
salesforce-metadata-visualizer-core (framework)
├── salesforce-metadata-plugins-* (plugin packages)
├── salesforce-metadata-visualizer-plugin-* (dynamic plugins)
└── VS Code Extensions (bundle dependencies via webpack)
```

## Development Workflow

### 1. Development Mode (Local Dependencies)

Switch to local file dependencies for development:

```bash
npm run dev:link
npm install           # REQUIRED: Links local packages
```

**⚠️ IMPORTANT**: Always run `npm install` after `dev:link` to apply the local file links properly.

### 2. Check Dependency Status

```bash
npm run dev:status    # Shows which packages are using local vs npm dependencies
```

### 3. Production Mode (NPM Dependencies)

Before publishing or committing, restore npm versions:

```bash
npm run dev:unlink
npm install           # REQUIRED: Restores npm registry packages
```

**⚠️ IMPORTANT**: Always run `npm install` after `dev:unlink` to restore proper npm packages.

## Build and Publish Order

### Prerequisites

- Local private registry running at `http://localhost:4873`
- All packages should be in production mode (run `dev:unlink` first)

### Phase 1: Core Framework

The framework must be published first as it's a dependency for plugins:

```bash
cd packages/framework
npm run build
npm unpublish salesforce-metadata-visualizer-core --force --registry http://localhost:4873 || true
npm publish --registry http://localhost:4873
```

### Phase 2: VS Code Extensions (Optional)

VS Code extensions bundle their dependencies and don't need to be published to npm:

```bash
# Visualizer Extension
cd packages/visualizer-vscode-ext
npm run build

# Previewer Extension
cd packages/previewer-vscode-ext
npm run build
```

## Available Scripts

### Workspace Scripts

```bash
npm run build              # Build all packages
npm run build:framework    # Build only framework
npm run build:visualizer   # Build only visualizer extension
npm run build:previewer    # Build only previewer extension

npm run dev:link          # Switch to local dependencies
npm run dev:unlink        # Restore npm dependencies
npm run dev:status        # Check dependency status

npm run test              # Run tests in all packages
npm run lint              # Lint all packages
npm run typecheck         # Type check all packages
npm run clean             # Clean build artifacts
```

### Package Scripts

Each package has its own scripts:
```bash
npm run build       # Build the package
npm run watch       # Watch mode for development
npm run test        # Run package tests
npm run lint        # Lint package code
npm run typecheck   # Type check package
npm run clean       # Clean package build artifacts
```

## Development Configuration Files

### dev-links.json
Maps package names to local file paths for development:
```json
{
  "packages": {
    "salesforce-metadata-visualizer-core": "/Users/.../packages/framework"
  }
}
```

### Backup Files
When using `dev:link`, backup files are created:
- `package.json.backup` - Original package.json with npm versions
- These are automatically cleaned up by `dev:unlink`
- They are gitignored and should not be committed

## Common Development Tasks

### Adding a New Dependency

1. Add to appropriate package.json
2. If it's a local package, add to dev-links.json
3. Run workflow: `dev:unlink → npm install → dev:link → npm install`

### Testing Changes

1. Make code changes in development mode (`dev:link`)
2. Build packages: `npm run build`
3. Test the changes
4. Before committing: `dev:unlink → npm install`

### Publishing Updates

1. Ensure you're in production mode: `npm run dev:unlink && npm install`
2. Update version numbers if needed
3. Follow the build and publish order above
4. Test the published packages

## Troubleshooting

### "Module not found" errors
- Check if you ran `npm install` after `dev:link`/`dev:unlink`
- Verify dev-links.json has correct absolute paths
- Check if target packages are built (`npm run build`)

### Package.json corruption
- Use `npm run dev:unlink` to restore from backup
- If backup is missing, manually restore npm versions

### Registry issues
- Verify private registry is running: `npm ping --registry http://localhost:4873`
- Check package exists: `npm view package-name --registry http://localhost:4873`
- Clear npm cache: `npm cache clean --force`

### Webpack/VS Code Extension Issues
- VS Code extensions bundle dependencies, don't rely on npm resolution
- Check webpack.config.js for external dependencies
- Rebuild extensions after framework changes

## Best Practices

1. **Always use production mode for commits**: Run `dev:unlink` before committing
2. **Test in both modes**: Verify functionality works with both local and npm dependencies
3. **Keep dev-links.json updated**: Add new local packages to the configuration
4. **Follow publish order**: Framework → Plugins → Extensions
5. **Run npm install**: Always after switching dependency modes

## File Structure

```
salesforce-metadata-visualizer/
├── packages/
│   ├── framework/              # Core SDK package
│   ├── visualizer-vscode-ext/  # VS Code visualizer extension
│   └── previewer-vscode-ext/   # VS Code previewer extension
├── scripts/                    # Development scripts
│   ├── use-local-deps.js      # Switch to local dependencies
│   ├── use-npm-deps.js        # Switch to npm dependencies
│   └── check-dep-status.js    # Check dependency status
├── dev-links.json             # Development links configuration
├── package.json               # Workspace configuration
└── DEVELOPMENT.md             # This file
```

---

## Legacy Documentation (VS Code Extensions)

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

This project includes several automation tools to improve code quality and development speed:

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

### Best Practices

1. **Always use production mode for commits**: Run `dev:unlink` before committing
2. **Test in both modes**: Verify functionality works with both local and npm dependencies
3. **Keep dev-links.json updated**: Add new local packages to the configuration
4. **Follow publish order**: Framework → Plugins → Extensions
5. **Run npm install**: Always after switching dependency modes