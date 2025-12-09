/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

/**
 * Directory name constants for plugin build structure
 *
 * Single source of truth for directory names used across the build pipeline.
 * These constants ensure consistency across:
 * - Framework: Constructing React build paths
 * - Plugins: Build scripts (build-react-apps.mjs, vite.config.ts)
 * - Extension: Path resolution (webpack.config.js, VSCodeVisualizationEngine)
 *
 * Path structure: {PLUGINS_DIST_DIR}/{PLUGINS_DIR}/{pluginId}/{REACT_UI_DIR_NAME}/
 * Example: dist/plugins/permissionset/ui/
 */

/**
 * Build output directory name
 * Used for plugin build outputs: dist/plugins/{pluginId}/ui/
 */
export const PLUGINS_DIST_DIR = 'dist';

/**
 * Plugins directory name
 * Used for organizing plugin builds: dist/plugins/{pluginId}/ui/
 * Also used in extension: {extensionUri}/plugins/{pluginId}/ui/
 */
export const PLUGINS_DIR = 'plugins';

/**
 * React UI directory name
 * Used for React app build outputs: dist/plugins/{pluginId}/ui/
 */
export const REACT_UI_DIR_NAME = 'ui';

