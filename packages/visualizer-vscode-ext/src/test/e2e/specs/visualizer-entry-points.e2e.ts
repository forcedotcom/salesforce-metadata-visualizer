/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import { expect } from 'chai';
import * as path from 'path';
// Minimal imports from vscode-extension-tester - only what's not provided by test-tools
import { VSBrowser, WebView, NotificationType } from 'vscode-extension-tester';
// Higher-level utilities from Salesforce test-tools
import {
  Duration,
  pause,
  openFile,
  openFolder,
} from '@salesforce/salesforcedx-vscode-test-tools/lib/src/core/index.js';
import {
  executeQuickPick,
  getWorkbench,
} from '@salesforce/salesforcedx-vscode-test-tools/lib/src/ui-interaction/index.js';

async function waitForExtensionActivation(
  filePath: string,
  fileName: string,
  timeoutMs: number = 60000
): Promise<void> {
  const driver = VSBrowser.instance.driver;
  await openFile(filePath);
  // Wait for editor to open
  await driver.wait(
    async () => {
      try {
        const titles = await getWorkbench().getEditorView().getOpenEditorTitles();
        if (titles.includes(fileName)) {
          console.log(`[E2E] File "${fileName}" confirmed open in editor.`);
          return true;
        }
        console.log(`[E2E] Waiting for file open. Current editors: ${JSON.stringify(titles)}`);
        return false;
      } catch (e) {
        console.log(`[E2E] Error checking editors during file open wait: ${e}`);
        return false;
      }
    },
    30000,
    'File did not open during activation wait'
  );
  // Poll for Visualize button = extension fully active
  let pollCount = 0;
  await driver.wait(
    async () => {
      pollCount++;
      try {
        const action = await getWorkbench().getEditorView().getAction('Visualize');
        if (action !== undefined) {
          console.log(`[E2E] "Visualize" button found after ${pollCount} polls.`);
          return true;
        }
        if (pollCount % 5 === 0) {
          console.log(`[E2E] Poll #${pollCount}: "Visualize" button not yet visible.`);
        }
        return false;
      } catch (e) {
        if (pollCount % 5 === 0) {
          console.log(`[E2E] Poll #${pollCount}: Error checking for Visualize button: ${e}`);
        }
        return false;
      }
    },
    timeoutMs,
    `Extension did not activate within ${timeoutMs}ms (polled ${pollCount} times)`
  );
}

describe('Metadata Visualizer E2E', function () {
  this.timeout(120000); // Increased timeout for E2E operations

  const testFileName = 'TestObject.object-meta.xml';
  const testFilePath = path.resolve(__dirname, '..', 'assets', testFileName);
  const workspacePath = path.resolve(__dirname, '..', 'assets');

  before(async function () {
    this.timeout(120000);
    await openFolder(workspacePath);
    await pause(Duration.seconds(3));
    try {
      await waitForExtensionActivation(testFilePath, testFileName, 90000);
    } catch (error) {
      // Capture diagnostic info before failing
      try {
        const center = await getWorkbench().openNotificationsCenter();
        const notifications = await center.getNotifications(NotificationType.Any);
        for (const n of notifications) {
          const msg = await n.getMessage();
          console.log(`[E2E] Notification: ${msg}`);
        }
        await center.close();
      } catch (diagError) {
        console.log(`[E2E] Could not read notifications: ${diagError}`);
      }
      throw error;
    }
  });

  beforeEach(async function () {
    this.timeout(30000);
    try {
      // Use command palette to close all editor groups (including locked webview groups)
      await executeQuickPick('View: Close All Editor Groups', Duration.seconds(5));
      await pause(Duration.seconds(1));
    } catch {
      // Fallback: try standard closeAllEditors
      try {
        await getWorkbench().getEditorView().closeAllEditors();
        await pause(Duration.seconds(1));
      } catch {
        /* non-fatal */
      }
    }
  });

  after(async () => {
    // Cleanup: Close all editors using getWorkbench() helper
    // Wrap in try-catch to prevent cleanup failures from failing the test suite
    try {
      // Press Escape multiple times to dismiss any dialogs that might be blocking
      const driver = VSBrowser.instance.driver;
      for (let i = 0; i < 3; i++) {
        await driver.actions().sendKeys('\uE00C').perform(); // Escape key
        await pause(Duration.milliseconds(200));
      }

      const workbench = getWorkbench();
      const editorView = workbench.getEditorView();
      await editorView.closeAllEditors();
    } catch (error) {
      console.log('Cleanup warning (non-fatal):', error);
    }
  });

  it('should open visualizer from command palette for a metadata file', async () => {
    // 1. Open the test file using openFile from test-tools (works in CI headless environments)
    console.log(`Opening test file: ${testFilePath}`);

    await openFile(testFilePath);

    // Wait for editor to open
    const driver = VSBrowser.instance.driver;
    await driver.wait(
      async () => {
        const workbench = getWorkbench();
        const editorView = workbench.getEditorView();
        const titles = await editorView.getOpenEditorTitles();
        if (titles.includes(testFileName)) {
          return true;
        }
        console.log(
          `Waiting for editor ${testFileName}. Current editors: ${JSON.stringify(titles)}`
        );
        return false;
      },
      30000,
      `Editor for ${testFileName} did not open in time`
    );

    // Verify file is open
    const workbench = getWorkbench();
    const editorView = workbench.getEditorView();
    const titles = await editorView.getOpenEditorTitles();
    expect(titles).to.include(testFileName);

    // Wait for Visualize button to confirm context variable is set
    await driver.wait(
      async () => {
        try {
          return (await getWorkbench().getEditorView().getAction('Visualize')) !== undefined;
        } catch {
          return false;
        }
      },
      15000,
      'Visualize button did not appear after opening file'
    );

    // 2. Invoke the "Visualize" command using test-tools helper
    // Use longer timeout to handle CI environments where UI can be slower
    await executeQuickPick('Visualization: Visualize', Duration.seconds(10));

    // 3. Wait for the Webview to load
    // The visualizer opens in a WebviewPanel with title 'Visualization'
    await driver.wait(
      async () => {
        try {
          const freshEditorView = getWorkbench().getEditorView();
          const tabs = await freshEditorView.getOpenEditorTitles();
          return tabs.includes('Visualization');
        } catch {
          return false;
        }
      },
      20000,
      'Visualization tab did not appear'
    );

    const editorViewAfter = getWorkbench().getEditorView();
    const openTabs = await editorViewAfter.getOpenEditorTitles();
    expect(openTabs).to.include('Visualization');

    // 4. Verify Webview Content
    const webview = new WebView();
    await webview.switchToFrame();

    try {
      // Check if the body exists as a basic health check
      const body = await driver.findElement({ css: 'body' });
      expect(await body.isDisplayed()).to.equal(true);
    } finally {
      await webview.switchBack();
    }
  });

  it('should open visualizer by clicking the editor title button', async () => {
    // 1. Open the test file using openFile from test-tools
    await openFile(testFilePath);

    // Wait for editor to fully open
    const driver = VSBrowser.instance.driver;
    await driver.wait(
      async () => {
        try {
          const titles = await getWorkbench().getEditorView().getOpenEditorTitles();
          return titles.includes(testFileName);
        } catch {
          return false;
        }
      },
      30000,
      `Editor for ${testFileName} did not open in time`
    );

    // 2. Click the editor title action
    // "Visualize" button should be present in the editor title area
    // Use retry loop for getAction as editor groups might be refreshing
    let action;
    await driver.wait(
      async () => {
        try {
          // Use getWorkbench() helper to get fresh EditorView
          const editorView = getWorkbench().getEditorView();
          action = await editorView.getAction('Visualize');
          return action !== undefined;
        } catch {
          return false;
        }
      },
      30000,
      'Could not find "Visualize" action button'
    );

    expect(action).to.not.equal(undefined);
    await action!.click();

    // 3. Wait for the Webview to load
    await driver.wait(
      async () => {
        try {
          const editorView = getWorkbench().getEditorView();
          const tabs = await editorView.getOpenEditorTitles();
          return tabs.includes('Visualization');
        } catch {
          return false;
        }
      },
      10000,
      'Visualization tab did not appear after clicking button'
    );

    const editorView = getWorkbench().getEditorView();
    const openTabs = await editorView.getOpenEditorTitles();
    expect(openTabs).to.include('Visualization');
  });
});
