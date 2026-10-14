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
import type { ElectronApplication, FrameLocator, Locator, Page } from '@playwright/test';
import { VSCODE_WEBVIEW_INNER, VSCODE_WEBVIEW_OUTER } from '../../fixtures/selectors.js';
import { uri, type Probe } from './probe.js';

export const VISUALIZATION_TAB = 'Visualization';

/** A tab of the editor area, by its label. */
export const tab = (page: Page, label: string): Locator =>
  page.locator(`.tabs-container .tab[aria-label*="${label}"]`);

/** The webview's content: the plugin page the extension painted, two frames deep. */
export const visualizerFrame = (page: Page): FrameLocator =>
  page.frameLocator(VSCODE_WEBVIEW_OUTER).frameLocator(VSCODE_WEBVIEW_INNER);

/** Open a file in the editor and wait for its tab. */
export const openFile = async (page: Page, probe: Probe, absolutePath: string): Promise<void> => {
  await probe.execute('vscode.open', [uri(absolutePath)]);
  const name = absolutePath.split('/').pop() ?? absolutePath;
  await tab(page, name).first().waitFor({ timeout: 30_000 });
};

/** The editor title "Visualize" button. It shows once the extension knows the file is visualizable. */
export const titleButton = (page: Page): Locator =>
  page.locator('.editor-actions a.action-label[aria-label="Visualize"]').first();

export const clickTitleButton = async (page: Page): Promise<void> => {
  await titleButton(page).click({ timeout: 30_000 });
};

const paletteShortcut = process.platform === 'darwin' ? 'Meta+Shift+P' : 'Control+Shift+P';

/** Run "Visualization: Visualize" from the command palette. */
export const visualizeFromPalette = async (page: Page): Promise<void> => {
  await page.keyboard.press(paletteShortcut);
  const input = page.locator('.quick-input-widget input.input');
  await input.waitFor();
  await input.fill('>Visualization: Visualize');
  // Fuzzy search also ranks "List Visualizer Plugins" for short queries, so click the exact row.
  const row = page
    .locator('.quick-input-list .monaco-list-row')
    .filter({ has: page.locator('.label-name', { hasText: /^Visualization: Visualize$/ }) });
  await row.first().click({ timeout: 15_000 });
};

/**
 * Pick an item of the context menu that is open. macOS menus are native (see
 * launch.ts), so the item is picked from the menu VS Code built; elsewhere the
 * menu is DOM and gets clicked.
 */
const chooseContextMenuItem = async (
  page: Page,
  app: ElectronApplication,
  label: string
): Promise<void> => {
  if (process.platform === 'darwin') {
    await page.waitForTimeout(250);
    const found = await app.evaluate((_electron, wanted) => {
      type Item = { label?: string; submenu?: { items: Item[] }; click: () => void };
      const held = (
        globalThis as unknown as {
          __e2eMenu?: { menu: { items: Item[] }; callback?: () => void };
        }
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
    if (!found) {
      throw new Error(`Context menu has no "${label}" item`);
    }
    return;
  }
  await page
    .locator('.monaco-menu .action-label', { hasText: new RegExp(`^${label}$`) })
    .first()
    .click();
};

/** Right-click inside the editor and pick "Visualize". */
export const visualizeFromEditorContextMenu = async (
  page: Page,
  app: ElectronApplication
): Promise<void> => {
  await page.locator('.monaco-editor .view-lines').first().click({ button: 'right' });
  await chooseContextMenuItem(page, app, 'Visualize');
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
  await row.first().click({ button: 'right', timeout: 15_000 });
  await chooseContextMenuItem(page, app, 'Visualize');
};

/** Wait for the visualizer tab and the page inside it. */
export const waitForVisualizer = async (page: Page): Promise<FrameLocator> => {
  await tab(page, VISUALIZATION_TAB).first().waitFor({ timeout: 30_000 });
  const frame = visualizerFrame(page);
  await frame.locator('#root').waitFor({ timeout: 45_000 });
  return frame;
};
