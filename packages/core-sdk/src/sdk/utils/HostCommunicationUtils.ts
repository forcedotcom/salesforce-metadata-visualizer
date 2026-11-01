/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import {
  WebviewMessageType,
  PluginDataResponse,
  SubmitEditResult,
  WebviewMessage,
  type EditRequest,
  type TranslationItem,
  type TranslationResponse,
} from '../webviewMessageTypes.js';

/** Single-flight guard: one in-flight getPluginData request at a time. */
let inFlightPluginDataRequest: Promise<PluginDataResponse | null> | null = null;

/**
 * Global type augmentation for platform-agnostic host communication.
 * Platform implementations provide window.__ExtensionHostPostMessage.
 */
declare global {
  interface Window {
    __ExtensionHostPostMessage?: (message: WebviewMessage) => void;
    /**
     * VS Code webview API accessor installed by the extension's bootstrap
     * (`vscodeHostApiBootstrap`), which wraps `acquireVsCodeApi()`. Present ONLY
     * in the VS Code host — the web adapter's bootstrap provides
     * `__ExtensionHostPostMessage` but never `getHostApi`. Used purely as the
     * host discriminator by {@link isVsCodeHost}; `__ExtensionHostPostMessage`
     * itself is provided by BOTH hosts, so it can't tell them apart.
     */
    getHostApi?: () => unknown;
    /** Immutable correlation id installed by hosts that support render scoping. */
    __ExtensionHostExpectedRenderId?: string;
  }
}

/**
 * True when the plugin iframe is running inside the VS Code extension host.
 *
 * The VS Code webview bootstrap installs `window.getHostApi` (its
 * `acquireVsCodeApi()` wrapper) before plugin code loads; browser hosts (the web
 * adapter, App Studio / Builder Central) never define it — they provide only
 * `__ExtensionHostPostMessage`. The vibe-edit hook uses this to render the new
 * composer UI ONLY in VS Code and keep the classic panel on the web — and,
 * because the composer is lazily imported behind this gate, to keep it out of
 * the web bundles entirely. SSR/eval-safe: false when there
 * is no `window`.
 */
export function isVsCodeHost(): boolean {
  return typeof window !== 'undefined' && typeof window.getHostApi === 'function';
}

/**
 * Browser hosts do not install an expected id, so correlation is intentionally
 * a no-op there. VS Code installs an immutable id in its page bootstrap.
 */
function matchesExpectedRender(message: WebviewMessage): boolean {
  const expectedRenderId = window.__ExtensionHostExpectedRenderId;
  return expectedRenderId === undefined || message.renderId === expectedRenderId;
}

/**
 * Send a message to the host via the platform-agnostic postMessage function.
 * Platform implementations provide window.__ExtensionHostPostMessage (e.g., VS Code via vscodeHostApiBootstrap).
 *
 * Fallback strategy:
 * 1. Try window.__ExtensionHostPostMessage (primary platform channel)
 * 2. If unavailable, try window.parent.postMessage (iframe fallback)
 * 3. If both fail, log error and return false
 *
 * @param message Message to send to host
 * @returns true if sent successfully, false if no communication channel available
 */
export function sendToHost(message: WebviewMessage): boolean {
  if (typeof window === 'undefined') {
    // eslint-disable-next-line no-console
    console.error('[sendToHost] Not in browser context');
    return false;
  }

  // Primary: Try platform-provided __ExtensionHostPostMessage
  if (typeof window.__ExtensionHostPostMessage === 'function') {
    try {
      window.__ExtensionHostPostMessage(message);
      return true;
    } catch (error) {
      // eslint-disable-next-line no-console
      console.error('[sendToHost] Error sending via __ExtensionHostPostMessage:', error);
      // Fall through to try window.parent
    }
  }

  // Fallback: Try window.parent for iframe contexts
  if (window.parent && window.parent !== window) {
    try {
      const targetOrigin =
        typeof window.location !== 'undefined' && window.location.origin
          ? window.location.origin
          : '*';
      window.parent.postMessage(message, targetOrigin);
      return true;
    } catch (error) {
      // eslint-disable-next-line no-console
      console.error('[sendToHost] Error sending via window.parent:', error);
    }
  }

  // eslint-disable-next-line no-console
  console.error('[sendToHost] No host communication channel available');
  return false;
}

/**
 * Submit an edit to the VS Code host and wait for its handoff acknowledgement.
 * Browser hosts retain the existing send-only protocol and must not call this.
 */
export function submitEditToHost(request: EditRequest): Promise<SubmitEditResult> {
  if (!isVsCodeHost() || typeof window.__ExtensionHostPostMessage !== 'function') {
    return Promise.reject(
      new Error('vibe-edit: acknowledged submission is only available in VS Code')
    );
  }

  const requestId = globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`;
  return new Promise((resolve, reject) => {
    const timeoutId = window.setTimeout(() => {
      cleanup();
      reject(new Error('vibe-edit: host acknowledgement timed out; the edit may still be pending'));
    }, 120000);
    const cleanup = () => {
      clearTimeout(timeoutId);
      window.removeEventListener('message', onMessage);
    };
    const onMessage = (event: MessageEvent) => {
      if (!isTrustedHostMessage(event)) {
        return;
      }
      const message = event.data as WebviewMessage;
      const payload = message.payload as SubmitEditResult | undefined;
      if (
        message.type !== WebviewMessageType.SUBMIT_EDIT_RESULT ||
        !matchesExpectedRender(message) ||
        payload?.requestId !== requestId
      ) {
        return;
      }
      cleanup();
      if (payload.result.delivered) {
        resolve(payload);
      } else {
        reject(new Error(payload.result.detail ?? 'vibe-edit: host did not deliver the edit'));
      }
    };

    window.addEventListener('message', onMessage);
    try {
      window.__ExtensionHostPostMessage!({
        type: WebviewMessageType.SUBMIT_EDIT,
        payload: request,
        requestId,
      });
    } catch (error) {
      cleanup();
      reject(error);
    }
  });
}

/**
 * Request plugin data from the host via message passing.
 * Platform-agnostic implementation using window.__ExtensionHostPostMessage.
 *
 * Single-flight: concurrent calls share the same in-flight request; only one
 * message listener is registered until the response or timeout, then the listener
 * is removed. This avoids stacking listeners when invoked repeatedly.
 *
 * The platform bootstrap script must run before plugin code loads, ensuring
 * window.__ExtensionHostPostMessage is available when this function is called.
 *
 * Usage in plugin main.tsx:
 * ```typescript
 * const pluginData = await getPluginData();
 * if (!pluginData) {
 *   // Handle error
 *   return;
 * }
 * // Use pluginData.data, pluginData.context, pluginData.fileId
 * ```
 *
 * @param timeoutMs Maximum time to wait for response (default: 5000ms)
 * @returns Plugin data response or null if timeout/error
 */
export async function getPluginData(timeoutMs: number = 5000): Promise<PluginDataResponse | null> {
  // Fail fast if platform bootstrap hasn't run
  if (typeof window.__ExtensionHostPostMessage !== 'function') {
    // eslint-disable-next-line no-console
    console.error(
      '[getPluginData] Extension host postMessage not available. Ensure platform bootstrap has run.'
    );
    return Promise.resolve(null);
  }

  if (inFlightPluginDataRequest !== null) {
    return inFlightPluginDataRequest;
  }

  inFlightPluginDataRequest = new Promise((resolve) => {
    let timeoutId = 0;

    const messageHandler = (event: MessageEvent) => {
      if (!isTrustedHostMessage(event)) {
        return;
      }
      const message = event.data as WebviewMessage;

      if (
        message.type === WebviewMessageType.PLUGIN_DATA_RESPONSE &&
        matchesExpectedRender(message)
      ) {
        cleanup();
        resolve(message.payload as PluginDataResponse);
      }
    };

    function cleanup() {
      if (timeoutId) {
        clearTimeout(timeoutId);
        timeoutId = 0;
      }
      window.removeEventListener('message', messageHandler);
      inFlightPluginDataRequest = null;
    }

    window.addEventListener('message', messageHandler);

    timeoutId = window.setTimeout(() => {
      // eslint-disable-next-line no-console
      console.error('[getPluginData] Timeout waiting for plugin data');
      cleanup();
      resolve(null);
    }, timeoutMs);

    window.__ExtensionHostPostMessage!({
      type: WebviewMessageType.REQUEST_PLUGIN_DATA,
    });
  });

  return inFlightPluginDataRequest;
}

/**
 * Reject `message` events whose source isn't a trusted host.
 *
 * Trusted sources:
 *  - `null` — native host bridges that synthesize message events without an
 *    originating window (some embedders).
 *  - `window.parent` (when in an iframe) — the iframe host (web adapter case).
 *  - `window` itself (when at top level, i.e. `window.parent === window`) —
 *    VS Code's `webview.postMessage` delivers responses with `event.source`
 *    set to the webview's own window. There's no opener/parent that could
 *    forge messages in this context, so accepting self as the source is safe.
 *
 * Anything else (sibling iframes, popups) is dropped silently. The check has
 * to live on the receive side because postMessage targetOrigin only
 * constrains the recipient's origin, not the sender's.
 */
function isTrustedHostMessage(event: MessageEvent): boolean {
  if (event.source === null) {
    return true;
  }
  if (typeof window === 'undefined') {
    return false;
  }
  if (window.parent !== window && event.source === window.parent) {
    return true;
  }
  if (window.parent === window) {
    // Top-level context (VS Code webview, native host). No iframe parent, no
    // sibling frames, no popups — the only senders that can postMessage here
    // are this window itself or a host bridge that wraps it. VS Code in
    // particular delivers `webview.postMessage` responses with `event.source`
    // pointing at a cross-realm `WindowProxy` for this window, so identity
    // (`event.source === window`) fails. Trust any `Window`-typed source.
    const ctor = (event.source as { constructor?: { name?: string } } | null)?.constructor?.name;
    if (ctor === 'Window') {
      return true;
    }
  }
  return false;
}

/**
 * Subscribe to plugin data updates from the host.
 * Used to receive real-time updates when the underlying file changes.
 *
 * The callback is invoked whenever the host sends a PLUGIN_DATA_UPDATE message.
 * Unlike getPluginData(), this listener persists until the returned unsubscribe
 * function is called.
 *
 * Messages from sources other than the iframe host (or null for native
 * bridges) are dropped — see `isTrustedHostMessage`.
 *
 * Usage in plugin main.tsx:
 * ```typescript
 * useEffect(() => {
 *   const unsubscribe = onDataUpdate((freshData) => {
 *     // Re-render with updated data
 *     setData(freshData);
 *   });
 *   return unsubscribe; // Cleanup on unmount
 * }, []);
 * ```
 *
 * @param callback Function to call when data updates are received
 * @returns Unsubscribe function to remove the listener
 */
export function onDataUpdate(callback: (data: PluginDataResponse) => void): () => void {
  const messageHandler = (event: MessageEvent) => {
    if (!isTrustedHostMessage(event)) {
      return;
    }
    const message = event.data as WebviewMessage;
    if (message.type === WebviewMessageType.PLUGIN_DATA_UPDATE && matchesExpectedRender(message)) {
      const payload = message.payload as PluginDataResponse;
      callback(payload);
    }
  };

  window.addEventListener('message', messageHandler);

  // Return unsubscribe function
  return () => {
    window.removeEventListener('message', messageHandler);
  };
}

/** Default wait for a host to answer {@link requestTranslations}. */
export const TRANSLATION_REQUEST_TIMEOUT_MS = 4000;

/**
 * Ask the host to translate display labels. Best-effort and never rejects: it
 * resolves to `{}` when there is nothing to translate, no host channel, the host
 * does not implement translation (it simply never answers), or the wait times out.
 * Callers keep their master labels in every one of those cases.
 *
 * The plugin does not say which language it wants — the host owns the user's
 * locale and returns labels already in it.
 *
 * @param items Elements whose labels should be translated.
 * @param timeoutMs Maximum wait for the host's answer.
 * @returns Translated labels by item key (possibly empty).
 */
export function requestTranslations(
  items: TranslationItem[],
  timeoutMs: number = TRANSLATION_REQUEST_TIMEOUT_MS
): Promise<Record<string, string>> {
  if (items.length === 0 || typeof window === 'undefined') {
    return Promise.resolve({});
  }
  if (typeof window.__ExtensionHostPostMessage !== 'function') {
    return Promise.resolve({});
  }

  const requestId = globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`;
  return new Promise((resolve) => {
    let timeoutId = 0;
    const cleanup = () => {
      if (timeoutId) {
        clearTimeout(timeoutId);
        timeoutId = 0;
      }
      window.removeEventListener('message', onMessage);
    };
    const onMessage = (event: MessageEvent) => {
      if (!isTrustedHostMessage(event)) {
        return;
      }
      const message = event.data as WebviewMessage;
      if (
        message?.type !== WebviewMessageType.TRANSLATIONS_RESPONSE ||
        message.requestId !== requestId ||
        !matchesExpectedRender(message)
      ) {
        return;
      }
      cleanup();
      resolve(
        sanitizeTranslations((message.payload as TranslationResponse | undefined)?.translations)
      );
    };

    window.addEventListener('message', onMessage);
    timeoutId = window.setTimeout(() => {
      cleanup();
      resolve({});
    }, timeoutMs);

    try {
      window.__ExtensionHostPostMessage!({
        type: WebviewMessageType.REQUEST_TRANSLATIONS,
        payload: { items },
        requestId,
      });
    } catch {
      cleanup();
      resolve({});
    }
  });
}

/** Keep only string values from an untrusted host payload. */
function sanitizeTranslations(raw: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  if (typeof raw !== 'object' || raw === null) {
    return out;
  }
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof value === 'string' && value.trim() !== '') {
      out[key] = value;
    }
  }
  return out;
}
