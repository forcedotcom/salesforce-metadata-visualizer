/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

/**
 * Information about visualization availability for a file.
 * Used for cross-extension communication with Agentforce Vibes (A4D).
 */
export interface VisualizationInfo {
  /** Whether visualization is available for the file */
  available: boolean;
  /** ID of the plugin that can visualize the file (e.g., "object", "flow") */
  pluginId?: string;
  /** Display name of the plugin */
  pluginName?: string;
  /** Whether auto-load visualization setting is enabled */
  autoLoadEnabled?: boolean;
}
