/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import type { SanitizedPluginError, ShowVisualizerDataFailureCode } from './ShowVisualizerData';

export type UpdateVisualizerDataFailureCode =
  | ShowVisualizerDataFailureCode
  | 'stale_render'
  | 'plugin_mismatch'
  | 'caller_mismatch'
  | 'delivery_failed';

export type UpdateVisualizerDataResult =
  | { ok: true; renderId: string; revision: number }
  | {
      ok: false;
      code: UpdateVisualizerDataFailureCode;
      error?: SanitizedPluginError;
    };

export interface UpdateVisualizerDataArgs {
  renderId: string;
  data: unknown;
  pluginId: string;
  callerId: string;
}
