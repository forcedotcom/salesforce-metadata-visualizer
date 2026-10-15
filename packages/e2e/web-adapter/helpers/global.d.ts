/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

/**
 * E2E BASELINE (PRs touching this get the `e2e:tests-changed` label) — ambient types for the host hooks parent.html installs
 * on the harness page's `window`, so specs can call them from `page.evaluate`.
 */
export {};

declare global {
  interface Window {
    /** Post a host message to the loaded bundle, as-is. */
    __mvPost: (message: unknown) => void;
    /** Every message the bundle posted to the parent, in order. */
    __mvInbox: { type?: string; payload?: unknown }[];
    /** Every message the parent posted to the bundle, in order, with the targetOrigin used. */
    __mvSent: { type?: string; targetOrigin: string }[];
    /** Test fixture binding: called with each PLUGIN_ERROR as it arrives. */
    __mvOnPluginError: (message: unknown) => void;
  }
}
