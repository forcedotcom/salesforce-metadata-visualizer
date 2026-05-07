/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

/**
 * The host-plugin postMessage bridge.
 *
 * The package injects the script returned by `getBootstrapScript()` into
 * every plugin `index.html` before plugin code runs. The script must
 * define `window.__ExtensionHostPostMessage(msg)` per the core-sdk
 * `HostCommunicationUtils` contract — that's the global plugins call to
 * post messages to their host.
 *
 * Hosts that need different behavior (web-component embedding, Electron,
 * etc.) implement this interface. AppStudio uses the default
 * (`BrowserIframeHostBridge`).
 */
export interface IHostBridge {
  /**
   * Returns the `<script>` tag (with surrounding tags included) that the
   * package will inject into every plugin index.html before plugin scripts.
   */
  getBootstrapScript(): string;
}
