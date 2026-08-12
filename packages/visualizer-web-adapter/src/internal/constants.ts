/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

/**
 * Bootstrap script for browser-iframe hosts.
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
export const BROWSER_IFRAME_BOOTSTRAP = `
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

/**
 * Web-only scrollbar override, appended after the platform (VS Code design-system)
 * CSS when generating a browser iframe bundle.
 *
 * Why this exists: the design system's only scrollbar styling lives in core-sdk's
 * `vscode-design-system.css`, authored for the VS Code webview. It sets an opaque
 * thumb via `--vscode-scrollbarSlider-*` variables with a solid grey literal
 * fallback (`rgba(121,121,121,0.4)`). Inside VS Code those variables resolve and the
 * Electron webview renders the scrollbar as an auto-hiding overlay. On the plain web
 * (App Studio / a Chromium tab) the variables are undefined, so the fallback paints a
 * permanently-visible solid grey bar on any overflowing element (e.g. a schema object
 * card's field list). See the RCA: "Schema ERD Scrollbar — VS Code vs App Studio".
 *
 * This block appends after the platform CSS so it wins by source order, making the
 * scrollbar thin and auto-hiding on the web without touching the plugin, core-sdk, or
 * the VS Code path (this override is only concatenated on the web-adapter bundle path).
 * The thumb is transparent at rest and colours in on hover/interaction, matching the
 * overlay behaviour VS Code gives for free.
 */
export const WEB_SCROLLBAR_OVERRIDE_CSS = `
/* Web-only platform scrollbar override — appended after the VS Code platform CSS.
   VS Code is unaffected (this block is added only on the web-adapter bundle path). */

/* Firefox */
* {
  scrollbar-width: thin;
  scrollbar-color: transparent transparent;
}
*:hover {
  scrollbar-color: rgba(121, 121, 121, 0.5) transparent;
}

/* WebKit / Chromium (App Studio host) */
::-webkit-scrollbar {
  width: 10px;
  height: 10px;
}
::-webkit-scrollbar-track {
  background: transparent;
}
::-webkit-scrollbar-thumb {
  background: transparent; /* invisible at rest */
  border-radius: 10px;
  transition: background 0.2s ease;
}
/* Reveal only while the user interacts with the scrollable region */
:hover::-webkit-scrollbar-thumb {
  background: rgba(121, 121, 121, 0.4);
}
::-webkit-scrollbar-thumb:hover {
  background: rgba(100, 100, 100, 0.7);
}
`.trim();
