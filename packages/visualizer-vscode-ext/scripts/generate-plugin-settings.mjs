/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

/**
 * Discovers plugins from @salesforce/metadata-plugins and generates:
 * enabledPlugins VS Code configuration in package.json
 *
 * Usage: npm run generate:settings (runs node scripts/generate-plugin-settings.mjs)
 */

import { readFileSync, writeFileSync, renameSync, unlinkSync, existsSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { createRequire } from 'module';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const require = createRequire(import.meta.url);
const PACKAGE_JSON_PATH = join(__dirname, '..', 'package.json');
const ADVANCED_ONLY_PLUGIN_IDS = new Set(['flowintent']);

async function main() {
  try {
    require.resolve('@salesforce/metadata-plugins');
  } catch {
    console.error('Error: @salesforce/metadata-plugins not installed');
    console.error('Run: npm install');
    process.exit(1);
  }

  // fetch all available plugin visualizers
  const { getAllVisualizers } = await import('@salesforce/metadata-plugins');
  const visualizers = getAllVisualizers();

  if (!visualizers || visualizers.length === 0) {
    throw new Error('No plugins discovered from @salesforce/metadata-plugins');
  }

  const plugins = visualizers
    .map((plugin) => {
      const metadata = plugin.getMetadataPluginInfo();
      if (!metadata.id || !metadata.name) {
        console.warn(`Skipping plugin with missing id or name: ${JSON.stringify(metadata)}`);
        return null;
      }
      return {
        id: metadata.id,
        name: metadata.name,
        displayName: metadata.displayName ?? metadata.name,
        defaultEnabled: metadata.defaultEnabled ?? true,
      };
    })
    .filter(Boolean)
    .filter((plugin) => !ADVANCED_ONLY_PLUGIN_IDS.has(plugin.id))
    .sort((a, b) => a.displayName.localeCompare(b.displayName));

  console.log(`Found ${plugins.length} plugin(s)`);

  // generate the enabledPlugins configuration for extension's package.json
  let packageJson;
  try {
    const content = readFileSync(PACKAGE_JSON_PATH, 'utf8');
    packageJson = JSON.parse(content);
  } catch (error) {
    console.error('Error: package.json is corrupted or unreadable');
    console.error('  ', error.message);
    process.exit(1);
  }

  if (!packageJson.contributes?.configuration?.properties) {
    console.warn(
      'Warning: package.json is missing contributes.configuration.properties — scaffolding the structure before generating settings'
    );
    packageJson.contributes ??= {};
    packageJson.contributes.configuration ??= { title: 'Metadata Visualizer' };
    packageJson.contributes.configuration.properties ??= {};
  }

  const properties = {},
    defaults = {};

  for (const plugin of plugins) {
    properties[plugin.displayName] = {
      type: 'boolean',
    };
    defaults[plugin.displayName] = plugin.defaultEnabled;
  }

  const generatedSettings = {
    type: 'object',
    additionalProperties: false,
    properties,
    default: defaults,
    description:
      'To show or hide visualizations for a plugin, select or clear the corresponding checkbox and then reload the window.',
    scope: 'resource',
    order: 2,
  };

  packageJson.contributes.configuration.properties['salesforce.metadataVisualizer.enabledPlugins'] =
    generatedSettings;

  const packageJsonContent = JSON.stringify(packageJson, null, 2) + '\n';

  // Use atomic write pattern to prevent corruption on crash
  const tempPath = PACKAGE_JSON_PATH + '.tmp';
  try {
    writeFileSync(tempPath, packageJsonContent, 'utf8');
    renameSync(tempPath, PACKAGE_JSON_PATH);
  } catch (error) {
    // Clean up temp file on failure
    try {
      if (existsSync(tempPath)) unlinkSync(tempPath);
    } catch {}
    throw error;
  }
}

main().catch((error) => {
  console.error('Error:', error.message);
  process.exit(1);
});
