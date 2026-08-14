/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

const ADVANCED_ONLY_PLUGIN_DEFAULTS: Readonly<Record<string, boolean>> = {
  flowintent: false,
};

/**
 * Resolves plugin settings from the hidden advanced configuration and the
 * user-facing Enabled Plugins configuration.
 *
 * Advanced-only plugins are omitted from the Settings UI and can be enabled
 * only by setting their internal plugin ID to the boolean value true in
 * salesforce.metadataVisualizer.advanced. Stale Enabled Plugins values for
 * those plugins are intentionally ignored.
 */
export function resolvePluginSettings(
  enabledPlugins: Record<string, boolean>,
  advancedSettings: Record<string, unknown>,
  pluginDisplayNameToIdMap: ReadonlyMap<string, string>
): Record<string, unknown> {
  const enabledPluginsByIds: Record<string, boolean> = {};

  for (const [displayName, enabled] of Object.entries(enabledPlugins)) {
    const pluginId = pluginDisplayNameToIdMap.get(displayName);
    if (
      pluginId &&
      !Object.prototype.hasOwnProperty.call(ADVANCED_ONLY_PLUGIN_DEFAULTS, pluginId)
    ) {
      enabledPluginsByIds[pluginId] = enabled;
    }
  }

  const advancedOnlyPluginSettings = Object.fromEntries(
    Object.keys(ADVANCED_ONLY_PLUGIN_DEFAULTS).map((pluginId) => [
      pluginId,
      advancedSettings[pluginId] === true,
    ])
  );

  return {
    ...advancedSettings,
    ...advancedOnlyPluginSettings,
    ...enabledPluginsByIds,
  };
}
