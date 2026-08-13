/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import type { PluginError } from './PluginError.js';

/**
 * Outcome of a single visualization attempt. Either `result` is non-null
 * (success) or `error` holds the structured failure — never both, never
 * neither.
 */
export interface VisualizeOutcome<TResult = unknown> {
  readonly result: TResult | null;
  readonly error: PluginError | null;
}
