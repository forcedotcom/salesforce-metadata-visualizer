/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

/**
 * Categories of runtime errors that can occur during visualization
 */
export enum ErrorCategory {
  /** Errors during metadata file parsing (e.g., invalid XML, malformed structure) */
  Parsing = 'Parsing',

  /** Errors during metadata validation (e.g., missing required fields, invalid values) */
  Validation = 'Validation',

  /** Network-related errors (e.g., CDN failures, external resource loading) */
  Network = 'Network',

  /** Missing or invalid dependencies (e.g., parent object not found, related files missing) */
  Dependency = 'Dependency',

  /** Errors during visualization rendering (e.g., React component crashes, diagram generation failures) */
  Rendering = 'Rendering',

  /** Operations that exceed time limits */
  Timeout = 'Timeout',

  /** File system permission or access errors */
  Permission = 'Permission',

  /** Invalid plugin or framework configuration */
  Configuration = 'Configuration',

  /** Uncategorized or generic errors */
  Runtime = 'Runtime',
}

/**
 * Structured error object for plugin and framework errors
 *
 * This interface defines the contract for all errors reported by plugins
 * and the framework during visualization operations.
 */
export interface PluginError {
  /** Category of the error */
  category: ErrorCategory;

  /** Human-readable error message (short and descriptive) */
  message: string;

  /** Full stack trace or detailed error information (optional) */
  stackTrace?: string;

  /** Additional context data (e.g., field names, file paths, metadata) */
  context?: Record<string, unknown>;

  /** Plugin ID (auto-populated by framework) */
  pluginId?: string;

  /** File path being visualized (auto-populated by framework) */
  filePath?: string;
}
