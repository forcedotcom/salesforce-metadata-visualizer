/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

/**
 * Platform-agnostic configuration for plugin loading.
 *
 * Used by both the plugins repo and the framework to pass
 * user settings (e.g., feature flags).
 */
export interface PluginConfig {
  pluginSettings?: Record<string, unknown>;
}
