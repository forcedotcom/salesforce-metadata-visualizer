/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import type { IHostBridge } from './IHostBridge.js';

/**
 * Default `IHostBridge` for browser-iframe hosts.
 *
 * Defines `window.__ExtensionHostPostMessage` as a thin wrapper around
 * `window.parent.postMessage(msg, '*')`. The embedding host's parent
 * window is responsible for relaying the message to its server (e.g. via
 * a `POST /visualize` REST call).
 *
 * Self-checks at runtime that the script is actually running inside a
 * frame; logs an error if not, since `__ExtensionHostPostMessage` would
 * otherwise post to the same window.
 */
export class BrowserIframeHostBridge implements IHostBridge {
  getBootstrapScript(): string {
    return BROWSER_IFRAME_BOOTSTRAP;
  }
}

const BROWSER_IFRAME_BOOTSTRAP = `
<script>
(function() {
  if (window.parent === window) {
    console.error('[browser-bootstrap] Not running inside a frame; __ExtensionHostPostMessage needs a parent window.');
    return;
  }
  Object.defineProperty(window, '__ExtensionHostPostMessage', {
    value: function(msg) { window.parent.postMessage(msg, '*'); },
    writable: false,
    configurable: false
  });
})();
</script>
`.trim();
