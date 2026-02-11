/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

/**
 * Core SDK for Salesforce Metadata Visualization
 *
 * This package provides:
 * - Plugin contracts (visualization only)
 * - Shared types for plugin contracts
 * - Common utilities for plugins (XML parsing, etc.)
 *
 */

// SDK Contracts (minimal, visualization only)
export { IVisualizationPlugin } from './sdk/contracts/core/IVisualizationPlugin.js';
export { IMetadataParser } from './sdk/contracts/core/IMetadataParser.js';

// Types
export type { MetadataPluginInfo } from './sdk/contracts/types/MetadataPluginInfo.js';
export type { ValidationResult } from './sdk/contracts/types/ValidationResult.js';
export type { PluginContext } from './sdk/contracts/types/PluginContext.js';

// Platform Abstractions
export * from './sdk/abstractions/index.js';
export type { IPlatformContext } from './sdk/abstractions/core/IPlatformContext.js';
export type { IFileSystem } from './sdk/abstractions/services/IFileSystem.js';
export type { ILogger } from './sdk/abstractions/services/ILogger.js';

// Utilities
export { SalesforceXMLParser } from './sdk/utils/xmlParser.js';
export { Logger } from './sdk/utils/logger.js';
export { VizDependentPathsHelper } from './sdk/utils/vizDependentPathsHelper.js';

// Version Types
export type { VersionInfo } from './sdk/contracts/types/VersionInfo.js';

// Constants
export { PLUGINS_DIST_DIR, PLUGINS_DIR, REACT_UI_DIR_NAME } from './sdk/constants.js';

// Design System
export * from './sdk/design-system/index.js';
