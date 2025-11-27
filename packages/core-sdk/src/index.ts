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
 * No base classes - plugins implement interfaces directly for simplicity.
 * No preview contracts - visualization only.
 * Platform abstractions are provided by the framework package.
 */

// SDK Contracts (minimal, visualization only)
export { IVisualizationPlugin } from './sdk/contracts/core/IVisualizationPlugin';
export { IMetadataParser } from './sdk/contracts/core/IMetadataParser';
export { IMetadataRenderer } from './sdk/contracts/core/IMetadataRenderer';
export { IVersionedParser } from './sdk/contracts/core/IVersionedParser';

// Types
export type { PluginMetadata } from './sdk/contracts/types/PluginMetadata';
export type { ValidationResult } from './sdk/contracts/types/ValidationResult';
export type { PluginContext } from './sdk/contracts/types/PluginContext';
export type { WebviewMessage, VisualizerAction } from './sdk/contracts/core/IVisualizationPlugin';

// Platform Abstractions (moved from framework to fix circular dependency)
export * from './abstractions';

// Utilities
export { SalesforceXMLParser } from './utils/xmlParser';
export { Logger } from './utils/logger';
