#!/usr/bin/env node

/**
 * Script to check the current dependency status of workspace packages
 * (local file paths vs npm registry versions)
 */

const fs = require('fs');
const path = require('path');
const { glob } = require('glob');

const ROOT_DIR = path.join(__dirname, '..');
const DEV_LINKS_FILE = path.join(ROOT_DIR, 'dev-links.json');

async function main() {
  console.log('📊 Checking workspace dependency status...\n');

  try {
    // Read dev-links configuration
    let localPackages = {};
    if (fs.existsSync(DEV_LINKS_FILE)) {
      const devLinksConfig = JSON.parse(fs.readFileSync(DEV_LINKS_FILE, 'utf8'));
      localPackages = devLinksConfig.packages || {};
    }

    // Read workspace configuration
    const rootPackageJson = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'package.json'), 'utf8'));
    const workspacePatterns = rootPackageJson.workspaces || [];

    let totalPackages = 0;
    let packagesWithLocalDeps = 0;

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
      const backupPath = packageJsonPath + '.backup';

      if (!fs.existsSync(packageJsonPath)) {
        continue;
      }

      const packageJson = JSON.parse(fs.readFileSync(packageJsonPath, 'utf8'));
      const hasBackup = fs.existsSync(backupPath);

      totalPackages++;

      console.log(`📦 ${packageJson.name} (${workspace})`);
      console.log(`   Backup: ${hasBackup ? '✅ exists' : '❌ none'}`);

      let hasLocalDeps = false;
      let localDepCount = 0;

      // Check all dependency types
      ['dependencies', 'devDependencies', 'peerDependencies'].forEach(depType => {
        if (packageJson[depType]) {
          Object.entries(packageJson[depType]).forEach(([depName, version]) => {
            if (localPackages[depName]) {
              const isLocal = version.startsWith('file:');
              console.log(`   ${depName}: ${isLocal ? '🔗 local' : '📦 npm'} (${version})`);
              if (isLocal) {
                hasLocalDeps = true;
                localDepCount++;
              }
            }
          });
        }
      });

      if (hasLocalDeps) {
        packagesWithLocalDeps++;
        console.log(`   Status: 🛠️  DEVELOPMENT MODE (${localDepCount} local deps)`);
      } else {
        console.log(`   Status: 🚀 PRODUCTION MODE`);
      }

      console.log('');
    }

    // Summary
    console.log('📋 Summary:');
    console.log(`   Total packages: ${totalPackages}`);
    console.log(`   Using local deps: ${packagesWithLocalDeps}`);
    console.log(`   Using npm deps: ${totalPackages - packagesWithLocalDeps}`);

    if (packagesWithLocalDeps > 0) {
      console.log('\n💡 Use "npm run dev:unlink" to restore npm dependencies');
    } else {
      console.log('\n💡 Use "npm run dev:link" to switch to local dependencies');
    }

  } catch (error) {
    console.error('❌ Error checking dependency status:', error.message);
    process.exit(1);
  }
}

main();