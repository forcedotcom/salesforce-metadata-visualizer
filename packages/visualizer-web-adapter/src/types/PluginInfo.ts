/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

/**
 * Public-facing description of a registered plugin.
 *
 * The host uses this to drive its "what can I visualize?" UI and to map
 * file names to plugin IDs. It contains only display-and-routing facts —
 * no parser references, no asset paths, no internal flags.
 */
export interface PluginInfo {
  readonly id: string;
  readonly displayName: string;
  readonly filePatterns: readonly string[];
  readonly priority?: number;
}
