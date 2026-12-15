/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import type { ErrorCategory } from '@salesforce/metadata-core-sdk';

/**
 * Failure codes of a call without `filePath`. A call with `filePath` can return
 * all of them except `plugin_not_payload_capable`.
 */
export type PayloadRenderFailureCode =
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

/**
 * Failure codes only a call with `filePath` returns. `file_not_supported` opens
 * no panel. For `decoration_unsupported` and `decoration_rejected` the panel
 * still shows the file, without the Decoration.
 */
export type FileRenderFailureCode =
  | 'file_not_supported'
  | 'unsaved_changes'
  | 'decoration_unsupported'
  | 'decoration_rejected';

export type ShowVisualizerDataFailureCode = PayloadRenderFailureCode | FileRenderFailureCode;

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
  /**
   * Without `filePath`, the payload the named plugin parses. With `filePath`, the
   * Decoration laid over that file for one parse.
   */
  data: unknown;
  /** With `filePath`, must be the plugin that renders that file. */
  pluginId: string;
  callerId: string;
  /** Workspace file to render. Absolute, or relative to the first workspace folder. */
  filePath?: string;
}
