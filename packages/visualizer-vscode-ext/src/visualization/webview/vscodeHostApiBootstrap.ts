/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

/**
 * VS Code platform-specific webview setup script.
 * Provides the platform-agnostic window.__ExtensionHostPostMessage function required by core-sdk.
 * This abstracts VS Code's acquireVsCodeApi() so plugins remain platform-agnostic.
 *
 * See: packages/core-sdk/docs/platform-integration.md for other platform implementations.
 */
const WEBVIEW_SETUP_SCRIPT = `
  <script>
    (function() {
      if (typeof acquireVsCodeApi !== 'function') return;
      var api = acquireVsCodeApi();
      window.getHostApi = function() { return api; };
      if (typeof api.postMessage !== 'function') return;

      // Expose platform-agnostic postMessage function for plugins
      Object.defineProperty(window, '__ExtensionHostPostMessage', {
        value: function(msg) { api.postMessage(msg); },
        writable: false,
        configurable: false
      });
    })();
  </script>
`;

/**
 * Returns the webview setup script string (for tests).
 */
export function getWebviewSetupScript(): string {
  return WEBVIEW_SETUP_SCRIPT.trim();
}

function injectBeforeClosingTag(html: string, script: string): string {
  if (html.includes('</head>')) {
    return html.replace('</head>', `${script}\n</head>`);
  }
  if (html.includes('</body>')) {
    return html.replace('</body>', `${script}\n</body>`);
  }
  return html + script;
}

/**
 * Injects the webview setup script (__ExtensionHostPostMessage) so it runs before other scripts.
 * This provides the platform-agnostic communication function for plugins.
 */
export function injectWebviewSetup(html: string): string {
  return injectBeforeClosingTag(html, getWebviewSetupScript());
}
