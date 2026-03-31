#!/usr/bin/env node

/**
 * prepare-release.js — Release preparation script
 *
 * Usage:
 *   node scripts/prepare-release.js --package <core-sdk|viz-core|vscode-ext> --bump <patch|minor|major> [--version <explicit>]
 *
 * Bumps the version in the target package's package.json, and if bumping core-sdk,
 * updates any non-file: dependency references in downstream packages.
 * Outputs a JSON manifest to stdout.
 */

import { readFileSync, writeFileSync, existsSync } from 'fs';
import { resolve, join, relative, dirname } from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const REPO_ROOT = resolve(__dirname, '..');

const PACKAGE_MAP = {
  'core-sdk': {
    dir: 'core-sdk',
    name: '@salesforce/metadata-core-sdk',
  },
  'viz-core': {
    dir: 'framework',
    name: '@salesforce/metadata-visualizer-core',
  },
  'vscode-ext': {
    dir: 'visualizer-vscode-ext',
    name: 'salesforcedx-metadata-visualizer-vscode',
  },
};

// Packages that depend on core-sdk
const CORE_SDK_DEPENDENTS = ['framework', 'visualizer-vscode-ext'];

// External package paths for reading versions during file: swap
// Check CI path (inside workspace) first, then local dev path (sibling directory)
const PLUGINS_PKG_CI = resolve(REPO_ROOT, 'salesforce-metadata-plugins', 'package.json');
const PLUGINS_PKG_LOCAL = resolve(REPO_ROOT, '..', 'salesforce-metadata-plugins', 'package.json');
const EXTERNAL_PACKAGES = {
  '@salesforce/metadata-plugins': existsSync(PLUGINS_PKG_CI) ? PLUGINS_PKG_CI : PLUGINS_PKG_LOCAL,
};

function parseArgs(argv) {
  const args = {};
  for (let i = 2; i < argv.length; i++) {
    if (argv[i] === '--package' && argv[i + 1]) {
      args.package = argv[++i];
    } else if (argv[i] === '--bump' && argv[i + 1]) {
      args.bump = argv[++i];
    } else if (argv[i] === '--version' && argv[i + 1]) {
      args.version = argv[++i];
    }
  }
  return args;
}

function bumpVersion(currentVersion, bumpType) {
  const parts = currentVersion.split('.');
  if (parts.length !== 3 || parts.some((p) => isNaN(Number(p)))) {
    throw new Error(
      `Invalid version format "${currentVersion}". Expected x.y.z`
    );
  }
  let [major, minor, patch] = parts.map(Number);
  switch (bumpType) {
    case 'major':
      major++;
      minor = 0;
      patch = 0;
      break;
    case 'minor':
      minor++;
      patch = 0;
      break;
    case 'patch':
      patch++;
      break;
    default:
      throw new Error(
        `Invalid bump type "${bumpType}". Must be patch, minor, or major.`
      );
  }
  return `${major}.${minor}.${patch}`;
}

function validateVersion(version) {
  const parts = version.split('.');
  if (parts.length !== 3 || parts.some((p) => isNaN(Number(p)) || Number(p) < 0)) {
    throw new Error(
      `Invalid explicit version "${version}". Expected x.y.z with non-negative integers.`
    );
  }
}

function readPackageJson(packageDir) {
  const filePath = join(REPO_ROOT, 'packages', packageDir, 'package.json');
  const content = readFileSync(filePath, 'utf8');
  return { filePath, data: JSON.parse(content) };
}

function writePackageJson(filePath, data) {
  writeFileSync(filePath, JSON.stringify(data, null, 2) + '\n', 'utf8');
}

function main() {
  const args = parseArgs(process.argv);

  if (!args.package) {
    console.error(
      'Error: --package is required. Must be one of: core-sdk, viz-core, vscode-ext'
    );
    process.exit(1);
  }

  if (!PACKAGE_MAP[args.package]) {
    console.error(
      `Error: Unknown package "${args.package}". Must be one of: core-sdk, viz-core, vscode-ext`
    );
    process.exit(1);
  }

  if (!args.bump && !args.version) {
    console.error('Error: Either --bump or --version is required.');
    process.exit(1);
  }

  if (args.bump && !['patch', 'minor', 'major'].includes(args.bump)) {
    console.error(
      `Error: Invalid bump type "${args.bump}". Must be patch, minor, or major.`
    );
    process.exit(1);
  }

  const pkgInfo = PACKAGE_MAP[args.package];
  const { filePath, data } = readPackageJson(pkgInfo.dir);
  const oldVersion = data.version;

  let newVersion;
  if (args.version) {
    validateVersion(args.version);
    newVersion = args.version;
  } else {
    newVersion = bumpVersion(oldVersion, args.bump);
  }

  // Update the target package version
  data.version = newVersion;
  writePackageJson(filePath, data);

  const updatedFiles = [relative(REPO_ROOT, filePath)];

  // If bumping core-sdk, update references in dependents (swap file: -> npm caret range)
  if (args.package === 'core-sdk') {
    for (const depDir of CORE_SDK_DEPENDENTS) {
      const dep = readPackageJson(depDir);
      let changed = false;

      for (const depType of ['dependencies', 'devDependencies', 'peerDependencies']) {
        const deps = dep.data[depType];
        if (deps && deps['@salesforce/metadata-core-sdk'] !== undefined) {
          const currentRef = deps['@salesforce/metadata-core-sdk'];
          if (currentRef.startsWith('file:')) {
            deps['@salesforce/metadata-core-sdk'] = `^${newVersion}`;
          } else {
            deps['@salesforce/metadata-core-sdk'] = newVersion;
          }
          changed = true;
        }
      }

      if (changed) {
        writePackageJson(dep.filePath, dep.data);
        updatedFiles.push(relative(REPO_ROOT, dep.filePath));
      }
    }
  }

  // If bumping viz-core, swap file: references to npm versions in framework's dependencies
  if (args.package === 'viz-core') {
    const dep = readPackageJson('framework');
    let changed = false;

    for (const depType of ['dependencies', 'devDependencies', 'peerDependencies']) {
      const deps = dep.data[depType];
      if (!deps) continue;

      // Swap file: ref for @salesforce/metadata-plugins
      if (deps['@salesforce/metadata-plugins']?.startsWith('file:')) {
        try {
          const pluginsPkg = JSON.parse(readFileSync(EXTERNAL_PACKAGES['@salesforce/metadata-plugins'], 'utf8'));
          deps['@salesforce/metadata-plugins'] = `^${pluginsPkg.version}`;
          changed = true;
        } catch (err) {
          console.error(`Warning: Could not read plugins package.json: ${err.message}`);
        }
      }

      // Swap file: ref for @salesforce/metadata-core-sdk
      if (deps['@salesforce/metadata-core-sdk']?.startsWith('file:')) {
        const coreSdk = readPackageJson('core-sdk');
        deps['@salesforce/metadata-core-sdk'] = `^${coreSdk.data.version}`;
        changed = true;
      }
    }

    if (changed) {
      writePackageJson(dep.filePath, dep.data);
      const relPath = relative(REPO_ROOT, dep.filePath);
      if (!updatedFiles.includes(relPath)) {
        updatedFiles.push(relPath);
      }
    }
  }

  const manifest = {
    package: pkgInfo.name,
    oldVersion,
    newVersion,
    updatedFiles,
  };

  console.log(JSON.stringify(manifest, null, 2));
}

main();
