/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

/**
 * E2E BASELINE (PRs touching this get the `e2e:tests-changed` label) — what a user does in the workbench.
 *
 * Each function is one real user action (click, keystroke, menu) or one wait
 * on what the workbench shows. Entry-point specs use these so they exercise the
 * real menus. Specs that only need a file open use `openFile`, which goes
 * through `vscode.open`.
 */
import path from 'node:path';
import type { ElectronApplication, FrameLocator, Locator, Page } from '@playwright/test';
import { VSCODE_WEBVIEW_INNER, VSCODE_WEBVIEW_OUTER } from '../../shared/selectors.js';
import { uri, type Probe } from './probe.js';

export const VISUALIZATION_TAB = 'Visualization';

/** For any one workbench action. CI runners are slow; a real hang still fails well inside the test timeout. */
const UI_TIMEOUT = 30_000;

/** A tab of the editor area, by its label. */
export const tab = (page: Page, label: string): Locator =>
  page.locator(`.tabs-container .tab[aria-label*="${label}"]`);

/** The webview's content: the plugin page the extension painted, two frames deep. */
export const visualizerFrame = (page: Page): FrameLocator =>
  page.frameLocator(VSCODE_WEBVIEW_OUTER).frameLocator(VSCODE_WEBVIEW_INNER);

/**
 * Open a file in the editor and wait until its tab is the active one, so the
 * next action (a title button, a right-click) acts on this file, not the last.
 */
export const openFile = async (page: Page, probe: Probe, absolutePath: string): Promise<void> => {
  await probe.execute('vscode.open', [uri(absolutePath)]);
  const name = path.basename(absolutePath);
  await page
    .locator(`.tabs-container .tab.active[aria-label*="${name}"]`)
    .first()
    .waitFor({ timeout: UI_TIMEOUT });
};

/** The editor title "Visualize" button. It shows once the extension knows the file is visualizable. */
export const titleButton = (page: Page): Locator =>
  page.locator('.editor-actions a.action-label[aria-label="Visualize"]').first();

export const clickTitleButton = async (page: Page): Promise<void> => {
  await titleButton(page).click({ timeout: UI_TIMEOUT });
};

const paletteShortcut = process.platform === 'darwin' ? 'Meta+Shift+P' : 'Control+Shift+P';

/** Run "Visualization: Visualize" from the command palette. */
export const visualizeFromPalette = async (page: Page): Promise<void> => {
  await page.keyboard.press(paletteShortcut);
  const input = page.locator('.quick-input-widget input.input');
  await input.waitFor({ timeout: UI_TIMEOUT });
  await input.fill('>Visualization: Visualize');
  // Fuzzy search also ranks "List Visualizer Plugins" for short queries, so click the exact row.
  const row = page
    .locator('.quick-input-list .monaco-list-row')
    .filter({ has: page.locator('.label-name', { hasText: /^Visualization: Visualize$/ }) });
  await row.first().click({ timeout: UI_TIMEOUT });
};

type HeldMenu = { menu: { items: unknown[] }; callback?: () => void };

/** Forget the menu held by the last right-click (see `holdNativeContextMenus` in launch.ts). */
const forgetHeldMenu = (app: ElectronApplication): Promise<void> =>
  app.evaluate(() => {
    delete (globalThis as unknown as { __e2eMenu?: HeldMenu }).__e2eMenu;
  });

/**
 * Open a context menu with `open` (a right-click) and pick one item.
 *
 * macOS menus are native (see launch.ts). The held menu is cleared first, then
 * polled until this right-click sets a new one, so a menu from an earlier click
 * is never used. Elsewhere the menu is DOM and gets clicked.
 */
const pickContextMenuItem = async (
  page: Page,
  app: ElectronApplication,
  open: () => Promise<void>,
  label: string
): Promise<void> => {
  if (process.platform !== 'darwin') {
    await open();
    await page
      .locator('.monaco-menu .action-label', { hasText: new RegExp(`^${label}$`) })
      .first()
      // VS Code installs menu mouse-up handlers 100ms after rendering to avoid accidental clicks.
      .click({ delay: 150, timeout: UI_TIMEOUT });
    return;
  }
  await forgetHeldMenu(app);
  await open();
  const deadline = Date.now() + UI_TIMEOUT;
  for (;;) {
    const shown = await app.evaluate(
      () => (globalThis as unknown as { __e2eMenu?: HeldMenu }).__e2eMenu !== undefined
    );
    if (shown) {
      break;
    }
    if (Date.now() > deadline) {
      throw new Error('The context menu did not open');
    }
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  const found = await app.evaluate((_electron, wanted) => {
    type Item = { label?: string; submenu?: { items: Item[] }; click: () => void };
    const held = (
      globalThis as unknown as { __e2eMenu?: { menu: { items: Item[] }; callback?: () => void } }
    ).__e2eMenu;
    const walk = (items: Item[]): Item | undefined => {
      for (const item of items) {
        if (item.label === wanted) {
          return item;
        }
        const inner = item.submenu ? walk(item.submenu.items) : undefined;
        if (inner) {
          return inner;
        }
      }
      return undefined;
    };
    const item = held ? walk(held.menu.items) : undefined;
    item?.click();
    held?.callback?.();
    return item !== undefined;
  }, label);
  await forgetHeldMenu(app);
  if (!found) {
    throw new Error(`Context menu has no "${label}" item`);
  }
};

/** Right-click inside the editor and pick "Visualize". */
export const visualizeFromEditorContextMenu = async (
  page: Page,
  app: ElectronApplication
): Promise<void> => {
  await pickContextMenuItem(
    page,
    app,
    () => page.locator('.monaco-editor .view-lines').first().click({ button: 'right' }),
    'Visualize'
  );
};

/** Reveal the active file in the Explorer, right-click it and pick "Visualize". */
export const visualizeFromExplorerContextMenu = async (
  page: Page,
  app: ElectronApplication,
  probe: Probe,
  fileName: string
): Promise<void> => {
  await probe.execute('workbench.files.action.showActiveFileInExplorer');
  const row = page.locator('.explorer-viewlet .monaco-list-row', {
    has: page.locator('.label-name', { hasText: fileName }),
  });
  await pickContextMenuItem(
    page,
    app,
    () => row.first().click({ button: 'right', timeout: UI_TIMEOUT }),
    'Visualize'
  );
};

/** Wait for the visualizer tab and the page inside it. */
export const waitForVisualizer = async (page: Page): Promise<FrameLocator> => {
  await tab(page, VISUALIZATION_TAB).first().waitFor({ timeout: UI_TIMEOUT });
  const frame = visualizerFrame(page);
  await frame.locator('#root').waitFor({ timeout: 45_000 });
  return frame;
};
