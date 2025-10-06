/**
 * Simple test script to verify that build artifacts exist
 * Run with: node test-exports.js
 *
 * Note: The module requires 'vscode' which is only available in VS Code environment.
 * This test verifies that the build artifacts are created correctly.
 */

const fs = require("fs");
const path = require("path");

console.log("🧪 Testing salesforce-metadata-visualizer package build\n");

// Check that required files exist
const requiredFiles = [
  "out/index.js",
  "out/index.d.ts",
  "out/index.d.ts.map",
  "out/extension.js",
  "out/extension.d.ts",
  "out/parser/ObjectParser.d.ts",
  "out/parser/FlowParser.d.ts",
  "out/parser/FlexipageParser.d.ts",
  "out/preview/PreviewManager.d.ts",
  "out/webview/MetadataVisualizerPanel.d.ts",
  "out/webview/ERDPanel.d.ts",
];

console.log("Checking build artifacts:");
let allFilesExist = true;

requiredFiles.forEach((file) => {
  const filePath = path.join(__dirname, file);
  if (fs.existsSync(filePath)) {
    const stats = fs.statSync(filePath);
    console.log(`  ✅ ${file} (${(stats.size / 1024).toFixed(2)} KB)`);
  } else {
    console.log(`  ❌ ${file} - NOT FOUND`);
    allFilesExist = false;
  }
});

// Check package.json has correct fields
console.log("\nChecking package.json configuration:");
const packageJson = require("./package.json");

const requiredFields = {
  main: "./out/extension.js",
  types: "./out/index.d.ts",
};

Object.entries(requiredFields).forEach(([field, expectedValue]) => {
  if (packageJson[field] === expectedValue) {
    console.log(`  ✅ ${field}: ${expectedValue}`);
  } else {
    console.log(
      `  ❌ ${field}: expected "${expectedValue}", got "${packageJson[field]}"`
    );
    allFilesExist = false;
  }
});

// Check exports field
if (packageJson.exports && packageJson.exports["."]) {
  console.log(`  ✅ exports field configured`);
} else {
  console.log(`  ❌ exports field missing`);
  allFilesExist = false;
}

// Check TypeScript declaration files content
console.log("\nChecking TypeScript declarations:");
const indexDts = fs.readFileSync(
  path.join(__dirname, "out/index.d.ts"),
  "utf8"
);

const expectedExports = [
  "PreviewManager",
  "ObjectParser",
  "FlowParser",
  "FlexipageParser",
  "MetadataVisualizerPanel",
  "ERDPanel",
  "SalesforceField",
  "SalesforceObject",
  "SalesforceFlow",
  "activate",
  "deactivate",
];

expectedExports.forEach((exportName) => {
  if (indexDts.includes(exportName)) {
    console.log(`  ✅ ${exportName} exported`);
  } else {
    console.log(`  ❌ ${exportName} not found in index.d.ts`);
    allFilesExist = false;
  }
});

// Summary
console.log("\n" + "=".repeat(60));
if (allFilesExist) {
  console.log("✅ All checks passed!");
  console.log("\n📦 Package is ready to be used as a library.");
  console.log("\nUsage in another VS Code extension:");
  console.log("  npm install file:../salesforce-metadata-visualizer");
  console.log(
    '  import { PreviewManager } from "salesforce-metadata-visualizer";'
  );
  process.exit(0);
} else {
  console.log("❌ Some checks failed. Please review the output above.");
  process.exit(1);
}
