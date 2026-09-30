#!/bin/bash
# =============================================================================
# E2E Automation Test Runner
# =============================================================================
# This script runs the end-to-end automation tests for the Metadata Visualizer
# extension. It builds the extension, packages it as a VSIX, and runs
# Selenium-based UI tests against a real VS Code instance.
# =============================================================================

set -e  # Exit immediately if any command fails

# Pin the VS Code version used for E2E tests. ExTester downloads "latest stable"
# by default, so every new VS Code release can silently break the tester's UI
# automation (e.g. "File did not open during activation wait"). Override via the
# CODE_VERSION env var when intentionally moving the pin forward (bump ExTester too).
CODE_VERSION="${CODE_VERSION:-1.136.0}"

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

