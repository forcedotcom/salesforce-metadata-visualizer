/**
 * Copyright (c) 2026, Salesforce, Inc.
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
function createWebviewSetupScript(renderId?: string): string {
  const serializedRenderId = JSON.stringify(renderId);
  return `
  <script>
    (function() {
      if (typeof acquireVsCodeApi !== 'function') return;
      var api = acquireVsCodeApi();
      if (typeof api.postMessage !== 'function') return;
      var expectedRenderId = ${serializedRenderId ?? 'undefined'};
      var facade = {
        postMessage: function(msg) {
          var outbound = expectedRenderId === undefined
            ? msg
            : Object.assign({}, msg, { renderId: expectedRenderId });
          api.postMessage(outbound);
        },
        getState: typeof api.getState === 'function' ? api.getState.bind(api) : undefined,
        setState: typeof api.setState === 'function' ? api.setState.bind(api) : undefined
      };
      window.getHostApi = function() { return facade; };

      if (expectedRenderId !== undefined) {
        Object.defineProperty(window, '__ExtensionHostExpectedRenderId', {
          value: expectedRenderId,
          writable: false,
          configurable: false
        });
      }

      // Expose platform-agnostic postMessage function for plugins
      Object.defineProperty(window, '__ExtensionHostPostMessage', {
        value: function(msg) { facade.postMessage(msg); },
        writable: false,
        configurable: false
      });
    })();
  </script>
`;
}

/**
 * Returns the webview setup script string (for tests).
 */
export function getWebviewSetupScript(renderId?: string): string {
  return createWebviewSetupScript(renderId).trim();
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
export function injectWebviewSetup(html: string, renderId?: string): string {
  return injectBeforeClosingTag(html, getWebviewSetupScript(renderId));
}
