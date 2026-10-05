#!/bin/bash
# =============================================================================
# E2E Automation Test Runner
# =============================================================================
# This script runs the end-to-end automation tests for the Metadata Visualizer
# extension. It builds the extension, packages it as a VSIX, and runs
# Selenium-based UI tests against a real VS Code instance.
# =============================================================================

set -e  # Exit immediately if any command fails

# VS Code version for E2E tests. "max" = the latest VS Code that THIS ExTester
# version officially supports (not latest-stable), so it self-advances as ExTester
# is upgraded and never outruns the tester's UI automation. Override via CODE_VERSION
# to pin a specific version (e.g. to reproduce a failure). Exported so `npm run test:e2e`
# runs against the same version downloaded below.
export CODE_VERSION="${CODE_VERSION:-max}"

echo ""
echo "=========================================="
echo "  E2E Automation Test Runner"
echo "=========================================="
echo "  VS Code version (pinned): ${CODE_VERSION}"
echo ""

# Step 1: Build all packages
echo " Building all packages..."
npm run build

# Step 2: Package the extension as VSIX
echo ""
echo " Packaging extension as VSIX..."
npm run package:visualizer

# Step 3: Setup test environment
echo ""
echo " Setting up test environment..."
cd packages/visualizer-vscode-ext

echo " Downloading VS Code test instance..."
npx extest get-vscode -c "$CODE_VERSION"

echo " Downloading ChromeDriver..."
npx extest get-chromedriver -c "$CODE_VERSION"

# Step 4: Install the extension and its dependencies in test VS Code
echo ""
echo " Installing required dependency: Salesforce Core Extension..."
npx extest install-from-marketplace salesforce.salesforcedx-vscode-core

echo " Installing extension in test VS Code..."
npx extest install-vsix -f salesforcedx-metadata-visualizer-vscode-*.vsix

# Step 5: Run E2E tests
echo ""
echo " Running E2E tests..."
npm run test:e2e

echo ""
echo "=========================================="
echo "  ✅ All E2E tests completed successfully!"
echo "=========================================="
echo ""

