/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import type { FileVisualizationResult } from '@salesforce/metadata-visualizer-core';
import type { PluginError } from '@salesforce/metadata-core-sdk';

/**
 * Wraps a single `visualize()` call. Either `result` is non-null (success)
 * or `error` holds the structured failure the framework's ErrorManager
 * captured during this specific call. Both fields are populated in-band so
 * callers don't need to read shared engine state.
 */
export interface VisualizeOutcome {
  readonly result: FileVisualizationResult | null;
  readonly error: PluginError | null;
}
