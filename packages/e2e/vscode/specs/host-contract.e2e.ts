/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

/**
 * E2E BASELINE (PRs touching this get the `e2e:tests-changed` label) — what the extension gives the plugin page.
 *
 * The host contract plugins rely on, checked in the real webview:
 *   - a read-only `__ExtensionHostPostMessage` bridge and `__ExtensionHostExpectedRenderId`
 *   - the host answers a request that carries that renderId (the facade stamps it)
 *   - a CSP nonce on every script the extension adds
 *   - CSS served from the webview resource origin
 *   - the real `--vscode-*` theme variables, the same ones the workbench uses
 */
import { FILES, SCHEMA } from '../../shared/plugin-cases.js';
import { drawn } from '../../shared/selectors.js';
import { expect, test } from '../helpers/vscode-test.js';
import { clickTitleButton, openFile, waitForVisualizer } from '../helpers/workbench.js';

test.beforeEach(async ({ page, probe, workspace }) => {
  await openFile(page, probe, workspace.file(FILES.schemaA));
  await clickTitleButton(page);
  await expect(drawn(await waitForVisualizer(page), SCHEMA.text)).toBeVisible();
});

test('the bridge is a function the page cannot replace', async ({ page }) => {
  const frame = await waitForVisualizer(page);
  const bridge = await frame.locator('#root').evaluate(() => {
    const descriptor = Object.getOwnPropertyDescriptor(window, '__ExtensionHostPostMessage');
    let redefineThrows = false;
    try {
      Object.defineProperty(window, '__ExtensionHostPostMessage', { value: () => undefined });
    } catch {
      redefineThrows = true;
    }
    return {
      isFunction: typeof descriptor?.value === 'function',
      writable: descriptor?.writable,
      configurable: descriptor?.configurable,
      redefineThrows,
    };
  });
  expect(bridge).toEqual({
    isFunction: true,
    writable: false,
    configurable: false,
    redefineThrows: true,
  });
});

test('the host answers a data request that carries the render id', async ({ page }) => {
  const frame = await waitForVisualizer(page);
  const reply = await frame.locator('#root').evaluate(
    (_el) =>
      new Promise<{ renderId: string; expected: string; hasData: boolean }>((resolve, reject) => {
        const expected = (window as unknown as Record<string, string>)
          .__ExtensionHostExpectedRenderId;
        const timer = setTimeout(() => reject(new Error('no PLUGIN_DATA_RESPONSE')), 10_000);
        window.addEventListener('message', function onMessage(event: MessageEvent) {
          const message = event.data as { type?: string; renderId?: string; payload?: unknown };
          if (message?.type === 'PLUGIN_DATA_RESPONSE' && message.renderId === expected) {
            clearTimeout(timer);
            window.removeEventListener('message', onMessage);
            resolve({
              renderId: message.renderId,
              expected,
              hasData: message.payload !== null && message.payload !== undefined,
            });
          }
        });
        // No renderId on purpose: the facade has to add it, or the host drops the request.
        (
          window as unknown as { __ExtensionHostPostMessage: (m: unknown) => void }
        ).__ExtensionHostPostMessage({ type: 'REQUEST_PLUGIN_DATA' });
      })
  );
  expect(reply.expected).toMatch(/^[\w-]{8,}$/);
  expect(reply).toEqual({ renderId: reply.expected, expected: reply.expected, hasData: true });
});

test('a new render gets a new render id', async ({ page, probe, workspace }) => {
  const read = async (): Promise<string> =>
    (await waitForVisualizer(page))
      .locator('#root')
      .evaluate(
        () => (window as unknown as Record<string, string>).__ExtensionHostExpectedRenderId
      );
  const first = await read();
  // Checked first: a bare `.not.toBe(first)` would also pass with both ids undefined.
  expect(first).toMatch(/^[\w-]{8,}$/);
  await openFile(page, probe, workspace.file(FILES.schemaC));
  await clickTitleButton(page);
  // Poll for the change itself: the old frame can still answer for a moment.
  await expect.poll(read).not.toBe(first);
  expect(await read()).toMatch(/^[\w-]{8,}$/);
});

test('every script the extension adds carries the CSP nonce', async ({ page }) => {
  const frame = await waitForVisualizer(page);
  const result = await frame.locator('#root').evaluate(() => {
    const csp =
      document
        .querySelector('meta[http-equiv="Content-Security-Policy"]')
        ?.getAttribute('content') ?? '';
    const nonce = /script-src[^;]*'nonce-([^']+)'/.exec(csp)?.[1] ?? '';
    // VS Code adds its own bootstrap script (#_vscodeApiScript) outside the extension's HTML.
    const scripts = [...document.querySelectorAll('script:not(#_vscodeApiScript)')];
    return {
      nonce,
      scripts: scripts.length,
      withoutNonce: scripts.filter((s) => s.getAttribute('nonce') !== nonce).length,
      defaultSrc: /default-src 'none'/.test(csp),
    };
  });
  expect(result.nonce.length).toBeGreaterThan(8);
  expect(result.scripts).toBeGreaterThan(0);
  expect(result.withoutNonce).toBe(0);
  expect(result.defaultSrc).toBe(true);
});

test('stylesheets load from the webview resource origin', async ({ page }) => {
  const frame = await waitForVisualizer(page);
  const sheets = await frame.locator('#root').evaluate(() =>
    [...document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]')].map((l) => ({
      href: l.href,
      loaded: l.sheet !== null,
    }))
  );
  expect(sheets.length).toBeGreaterThan(0);
  for (const sheet of sheets) {
    expect(sheet.href).toMatch(/^https:\/\/file\+\.vscode-resource\.vscode-cdn\.net\/.+\.css$/);
    expect(sheet.loaded).toBe(true);
  }
});

test('the page gets the real --vscode theme variables', async ({ page }) => {
  const frame = await waitForVisualizer(page);
  const variable = '--vscode-editor-background';
  const inWebview = await frame
    .locator('#root')
    .evaluate(
      (_el, name) => getComputedStyle(document.body).getPropertyValue(name).trim(),
      variable
    );
  // The workbench sets its theme variables on its own root element.
  const inWorkbench = await page
    .locator('.monaco-workbench')
    .evaluate((el, name) => getComputedStyle(el).getPropertyValue(name).trim(), variable);
  expect(inWebview).toMatch(/^#[0-9a-f]{6}/i);
  expect(inWebview).toBe(inWorkbench);
});
