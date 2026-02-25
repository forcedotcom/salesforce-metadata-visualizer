/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import { expect } from 'chai';
import * as path from 'path';
// Minimal imports from vscode-extension-tester - only what's not provided by test-tools
import { VSBrowser, WebView } from 'vscode-extension-tester';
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

describe('Metadata Visualizer E2E', function () {
  this.timeout(120000); // Increased timeout for E2E operations

  const testFileName = 'TestObject.object-meta.xml';
  const testFilePath = path.resolve(__dirname, '..', 'assets', testFileName);
  const workspacePath = path.resolve(__dirname, '..', 'assets');

  before(async function () {
    this.timeout(120000);
    await openFolder(workspacePath);
    await pause(Duration.seconds(10));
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

    // Wait for editor to settle
    await pause(Duration.seconds(2));

    // 2. Invoke the "Show Visualizer" command using test-tools helper
    // Use longer timeout to handle CI environments where UI can be slower
    await executeQuickPick('Visualization: Show Visualizer', Duration.seconds(10));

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
      10000,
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

    // Wait for editor to settle
    await pause(Duration.seconds(2));

    // 2. Click the editor title action
    // "Show Visualizer" button should be present in the editor title area
    // Use retry loop for getAction as editor groups might be refreshing
    const driver = VSBrowser.instance.driver;
    let action;
    await driver.wait(
      async () => {
        try {
          // Use getWorkbench() helper to get fresh EditorView
          const editorView = getWorkbench().getEditorView();
          action = await editorView.getAction('Show Visualizer');
          return action !== undefined;
        } catch {
          return false;
        }
      },
      30000,
      'Could not find "Show Visualizer" action button'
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
