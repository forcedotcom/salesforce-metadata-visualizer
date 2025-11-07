#!/usr/bin/env node

/**
 * Script to restore workspace packages to use npm registry versions
 * instead of local file dependencies.
 */

const fs = require('fs');
const path = require('path');
const { glob } = require('glob');

const ROOT_DIR = path.join(__dirname, '..');

async function main() {
  console.log('📦 Restoring npm registry dependencies...');

  try {
    // Read workspace configuration
    const rootPackageJson = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'package.json'), 'utf8'));
    const workspacePatterns = rootPackageJson.workspaces || [];

    let restoredCount = 0;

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
        console.log(`⚠️  Skipping ${workspace} - package.json not found`);
        continue;
      }

      if (!fs.existsSync(backupPath)) {
        console.log(`⚠️  Skipping ${workspace} - no backup found (already using npm deps?)`);
        continue;
      }

      // Restore from backup
      const backupContent = fs.readFileSync(backupPath, 'utf8');
      fs.writeFileSync(packageJsonPath, backupContent);

      // Remove backup file
      fs.unlinkSync(backupPath);

      console.log(`✅ Restored ${workspace} from backup`);
      restoredCount++;
    }

    if (restoredCount === 0) {
      console.log('📝 No packages to restore (all already using npm dependencies)');
    } else {
      console.log(`✅ Restored ${restoredCount} workspace packages to npm dependencies`);
      console.log('💡 Run "npm install" to update node_modules');
    }

  } catch (error) {
    console.error('❌ Error restoring npm dependencies:', error.message);
    process.exit(1);
  }
}

main();