#!/usr/bin/env node

/**
 * Script to switch workspace packages to use local file dependencies
 * for development instead of npm registry versions.
 */

const fs = require('fs');
const path = require('path');
const { glob } = require('glob');

const ROOT_DIR = path.join(__dirname, '..');
const DEV_LINKS_FILE = path.join(ROOT_DIR, 'dev-links.json');

async function main() {
  console.log('🔗 Switching to local development dependencies...');

  try {
    // Read dev-links configuration
    if (!fs.existsSync(DEV_LINKS_FILE)) {
      throw new Error(`dev-links.json not found at ${DEV_LINKS_FILE}`);
    }

    const devLinksConfig = JSON.parse(fs.readFileSync(DEV_LINKS_FILE, 'utf8'));
    const { packages: localPackages } = devLinksConfig;

    if (!localPackages || Object.keys(localPackages).length === 0) {
      console.log('📝 No local packages configured in dev-links.json');
      return;
    }

    console.log('📦 Local packages configured:');
    Object.entries(localPackages).forEach(([name, path]) => {
      console.log(`   ${name} -> ${path}`);
    });

    // Read workspace configuration
    const rootPackageJson = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'package.json'), 'utf8'));
    const workspacePatterns = rootPackageJson.workspaces || [];

    let updatedCount = 0;

    // Expand workspace patterns to find actual workspace directories
    const workspaces = [];
    for (const pattern of workspacePatterns) {
      if (pattern.includes('*')) {
        // Expand glob pattern
        const matches = glob.sync(pattern, { cwd: ROOT_DIR });
        workspaces.push(...matches);
      } else {
        // Direct workspace path
        workspaces.push(pattern);
      }
    }

    // Process each workspace
    for (const workspace of workspaces) {
      const workspacePath = path.join(ROOT_DIR, workspace);
      const packageJsonPath = path.join(workspacePath, 'package.json');

      if (!fs.existsSync(packageJsonPath)) {
        console.log(`⚠️  Skipping ${workspace} - package.json not found`);
        continue;
      }

      const packageJson = JSON.parse(fs.readFileSync(packageJsonPath, 'utf8'));
      let hasChanges = false;

      // Create backup
      const backupPath = packageJsonPath + '.backup';
      if (!fs.existsSync(backupPath)) {
        fs.writeFileSync(backupPath, JSON.stringify(packageJson, null, 2));
        console.log(`💾 Created backup: ${path.relative(ROOT_DIR, backupPath)}`);
      }

      // Update dependencies
      ['dependencies', 'devDependencies', 'peerDependencies'].forEach(depType => {
        if (packageJson[depType]) {
          Object.keys(packageJson[depType]).forEach(depName => {
            if (localPackages[depName]) {
              const localPath = `file:${localPackages[depName]}`;
              if (packageJson[depType][depName] !== localPath) {
                console.log(`🔄 ${workspace}: ${depName} -> ${localPath}`);
                packageJson[depType][depName] = localPath;
                hasChanges = true;
              }
            }
          });
        }
      });

      // Save updated package.json
      if (hasChanges) {
        fs.writeFileSync(packageJsonPath, JSON.stringify(packageJson, null, 2) + '\n');
        updatedCount++;
      }
    }

    console.log(`✅ Updated ${updatedCount} workspace packages`);
    console.log('💡 Run "npm install" to apply the changes');
    console.log('💡 Use "npm run dev:unlink" to restore npm versions');

  } catch (error) {
    console.error('❌ Error switching to local dependencies:', error.message);
    process.exit(1);
  }
}

main();