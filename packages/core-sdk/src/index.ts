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
export { IVisualizationPlugin } from './sdk/contracts/core/IVisualizationPlugin';
export { IMetadataParser } from './sdk/contracts/core/IMetadataParser';
export { IMetadataRenderer } from './sdk/contracts/core/IMetadataRenderer';
export { IVersionedParser } from './sdk/contracts/core/IVersionedParser';
export type { RenderingResult, RenderingType } from './sdk/contracts/types/RenderingResult';

// Types
export type { PluginMetadata } from './sdk/contracts/types/PluginMetadata';
export type { ValidationResult } from './sdk/contracts/types/ValidationResult';
export type { PluginContext } from './sdk/contracts/types/PluginContext';

// Platform Abstractions
export * from './sdk/abstractions';

// Utilities
export { SalesforceXMLParser } from './sdk/utils/xmlParser';
export { Logger } from './sdk/utils/logger';

// Constants
export { PLUGINS_DIST_DIR, PLUGINS_DIR, REACT_UI_DIR_NAME } from './sdk/constants';

// React Support (optional - plugin teams can use for React apps)
export * from './sdk/react';
