/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

const PAYLOAD_ONLY_PLUGIN_IDS = new Set(['flowintent']);

/**
 * Resolves plugin settings from the hidden advanced configuration and the
 * user-facing Enabled Plugins configuration.
 *
 * Payload-only plugins are omitted from Enabled Plugins. The normalized
 * `advanced.payloadPlugins` allowlist is their single configuration gate;
 * stale per-plugin booleans are intentionally ignored.
 */
export function resolvePluginSettings(
  enabledPlugins: Record<string, boolean>,
  advancedSettings: Record<string, unknown>,
  pluginDisplayNameToIdMap: ReadonlyMap<string, string>
): Record<string, unknown> {
  const enabledPluginsByIds: Record<string, boolean> = {};

  for (const [displayName, enabled] of Object.entries(enabledPlugins)) {
    const pluginId = pluginDisplayNameToIdMap.get(displayName);
    if (pluginId && !PAYLOAD_ONLY_PLUGIN_IDS.has(pluginId)) {
      enabledPluginsByIds[pluginId] = enabled;
    }
  }

  const payloadPlugins = Array.isArray(advancedSettings.payloadPlugins)
    ? advancedSettings.payloadPlugins
        .filter((value): value is string => typeof value === 'string')
        .map((value) => value.trim())
        .filter((value) => value === '*' || (value.length >= 1 && value.length <= 128))
    : [];
  const {
    flowintent: _legacyFlowIntentFlag,
    payloadPlugins: _rawPayloadPlugins,
    ...advanced
  } = advancedSettings;

  return {
    ...advanced,
    payloadPlugins,
    ...enabledPluginsByIds,
  };
}
