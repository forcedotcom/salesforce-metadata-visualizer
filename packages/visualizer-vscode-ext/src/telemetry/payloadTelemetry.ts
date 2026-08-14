/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/
export const PayloadTelemetryEvent = {
  REJECTED: 'visualization.data.rejected',
  LARGE_PAYLOAD: 'visualization.data.largePayload',
  IFRAME_ERROR: 'visualization.data.iframeError',
  DISPLAY_ERROR: 'visualization.data.displayError',
  SUPERSEDED_BY_AUTOLOAD: 'visualization.data.supersededByAutoload',
} as const;
