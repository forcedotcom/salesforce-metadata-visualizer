/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import type { ErrorCategory } from '@salesforce/metadata-core-sdk';

export type ShowVisualizerDataFailureCode =
  | 'invalid_arguments'
  | 'caller_not_installed'
  | 'plugin_not_found'
  | 'plugin_disabled'
  | 'plugin_unavailable'
  | 'plugin_not_payload_capable'
  | 'unsafe_payload'
  | 'payload_too_large'
  | 'plugin_error'
  | 'superseded'
  | 'cancelled';

export interface SanitizedPluginError {
  category: ErrorCategory;
  phase?: string;
}

export type ShowVisualizerDataResult =
  | {
      ok: true;
      renderId: string;
      /** Private capability required to update this render. Never expose it to the webview. */
      updateToken: string;
    }
  | {
      ok: false;
      code: ShowVisualizerDataFailureCode;
      error?: SanitizedPluginError;
    };

export interface ShowVisualizerDataArgs {
  data: unknown;
  pluginId: string;
  callerId: string;
}
