/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

/**
 * Bootstrap script that acquires the VS Code webview API once and exposes it via
 * window.getHostApi() so all consumers (ErrorBuilder, HeaderBar, ErrorPanel, mode templates)
 * can postMessage without re-acquiring. Centralized in visualizer-vscode-ext.
 */
const VSCODE_HOST_API_BOOTSTRAP_SCRIPT = `
  <script>
    (function() {
      if (typeof acquireVsCodeApi !== 'function') return;
      var api = acquireVsCodeApi();
      window.getHostApi = function() { return api; };
    })();
  </script>
`;

/**
 * Preload setup script: runs after bootstrap, sets window.__hostChannel as a frozen
 * object { postMessage } for ErrorBuilder. Platform-specific; other platforms define their own.
 */
const PRELOAD_SETUP_SCRIPT = `
  <script>
    (function() {
      var api = typeof window.getHostApi === 'function' ? window.getHostApi() : null;
      if (!api || typeof api.postMessage !== 'function') return;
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
 * Returns the bootstrap script string to inject into webview HTML.
 * When run, it sets window.getHostApi() to the acquireVsCodeApi() instance.
 */
export function getVscodeHostApiBootstrapScript(): string {
  return VSCODE_HOST_API_BOOTSTRAP_SCRIPT.trim();
}

/**
 * Returns the preload setup script string (runs after bootstrap, sets __hostChannel).
 */
export function getPreloadSetupScript(): string {
  return PRELOAD_SETUP_SCRIPT.trim();
}

/**
 * Injects the VS Code host API bootstrap script into HTML so it runs before other scripts.
 * Injects before </head> when present; otherwise before </body>; otherwise appends.
 */
export function injectVscodeHostApiBootstrap(html: string): string {
  const script = getVscodeHostApiBootstrapScript();
  if (html.includes('</head>')) {
    return html.replace('</head>', `${script}\n</head>`);
  }
  if (html.includes('</body>')) {
    return html.replace('</body>', `${script}\n</body>`);
  }
  return html + script;
}

/**
 * Injects bootstrap + preload setup so they run before other scripts.
 * Order: bootstrap (getHostApi) then preload (__hostChannel for ErrorBuilder).
 */
export function injectWebviewSetup(html: string): string {
  const bootstrap = getVscodeHostApiBootstrapScript();
  const preload = getPreloadSetupScript();
  const combined = bootstrap + '\n' + preload;
  if (html.includes('</head>')) {
    return html.replace('</head>', `${combined}\n</head>`);
  }
  if (html.includes('</body>')) {
    return html.replace('</body>', `${combined}\n</body>`);
  }
  return html + combined;
}
