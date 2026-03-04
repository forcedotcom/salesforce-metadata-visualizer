/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

/**
 * Single webview setup script: acquires the VS Code webview API, exposes getHostApi(),
 * and sets window.__hostChannel (frozen) for ErrorBuilder. Runs before other scripts.
 */
const WEBVIEW_SETUP_SCRIPT = `
  <script>
    (function() {
      if (typeof acquireVsCodeApi !== 'function') return;
      var api = acquireVsCodeApi();
      window.getHostApi = function() { return api; };
      if (typeof api.postMessage !== 'function') return;
      var hostChannel = Object.freeze({
        postMessage: function(msg) { api.postMessage(msg); }
      });
      Object.defineProperty(window, '__hostChannel', {
        value: hostChannel,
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
 * Injects the webview setup script (getHostApi + __hostChannel) so it runs before other scripts.
 */
export function injectWebviewSetup(html: string): string {
  return injectBeforeClosingTag(html, getWebviewSetupScript());
}
