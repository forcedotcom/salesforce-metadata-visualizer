/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

/**
 * Standardized Telemetry Event Names
 *
 * Event Naming Convention: `<category>.<action>_<result>`
 * - Category: plugin, visualization, preview, command
 * - Action: loaded, rendered, executed, toggled
 * - Result: success, error, summary (optional)
 *
 * Event Categories align with Product Metrics:
 * - ADOPTION: How users discover and access features (plugin.loaded, command.executed)
 * - ENGAGEMENT: How users interact with features (visualization.view_toggled)
 * - PERFORMANCE: How fast operations complete (*.loadTime, *.renderTime)
 * - RELIABILITY: How often errors occur (*.error, *.exception)
 */
export enum TelemetryEvents {
  // Plugin Lifecycle Events (ADOPTION + PERFORMANCE)
  PLUGIN_LOADED = 'plugin.loaded',
  PLUGINS_LOADED_SUMMARY = 'plugins.loaded_summary',
  PLUGIN_ERROR = 'plugin.error',
  PLUGIN_MANAGER_ERROR = 'plugin.manager_error',

  // Visualization Events (ADOPTION + PERFORMANCE + ENGAGEMENT)
  VISUALIZATION_REQUESTED = 'visualization.requested',
  VISUALIZATION_STARTED = 'visualization.started',
  VISUALIZATION_RENDERED = 'visualization.rendered',
  VISUALIZATION_ERROR = 'visualization.error',
  VISUALIZATION_VIEW_TOGGLED = 'visualization.view_toggled',

  // Command Events (ADOPTION)
  COMMAND_EXECUTED = 'command.executed',
  COMMAND_ERROR = 'command.error',

  // Extension Lifecycle Events (ADOPTION)
  EXTENSION_ACTIVATED = 'extension.activated',
  EXTENSION_DEACTIVATED = 'extension.deactivated',
}

/**
 * Standardized Property Keys for Telemetry Events
 */
export enum TelemetryPropertyKeys {
  // Plugin Properties
  PLUGIN_ID = 'pluginId',
  PLUGIN_NAME = 'pluginName',
  PLUGIN_VERSION = 'pluginVersion',
  PLUGIN_TYPE = 'pluginType',

  // Command Properties
  COMMAND_ID = 'commandId',
  COMMAND_SOURCE = 'commandSource',

  // Visualization/Preview Properties
  METADATA_TYPE = 'metadataType',
  VIEW_MODE = 'viewMode',
  PREVIOUS_VIEW_MODE = 'previousViewMode',
  IS_AUTO_TRIGGER = 'isAutoTrigger',

  // Error Properties
  ERROR_TYPE = 'errorType',
  ERROR_MESSAGE = 'errorMessage',
  ERROR_PHASE = 'errorPhase',

  // Context Properties
  FILE_EXTENSION = 'fileExtension',
  STATUS = 'status',
  NOTES = 'notes',
}

/**
 * Standardized Measurement Keys for Telemetry Events
 * All measurements are numeric values (durations in ms, counts, sizes in bytes)
 */
export enum TelemetryMeasurementKeys {
  // Performance Measurements (milliseconds)
  TOTAL_TIME = 'totalTime',
  LOAD_TIME = 'loadTime',
  TOTAL_LOAD_TIME = 'totalLoadTime',
  PARSE_TIME = 'parseTime',
  RENDER_TIME = 'renderTime',
  UPDATE_TIME = 'updateTime',

  // Count Measurements
  PLUGIN_COUNT = 'pluginCount',
  ERROR_COUNT = 'errorCount',
  FILE_COUNT = 'fileCount',
  LINE_COUNT = 'lineCount',

  // Size Measurements (bytes)
  FILE_SIZE = 'fileSize',
  OUTPUT_SIZE = 'outputSize',
}
