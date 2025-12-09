/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import { expect } from 'chai';
import * as path from 'path';
import { VSBrowser, Workbench, EditorView, WebDriver, WebView } from 'vscode-extension-tester';

describe('Metadata Visualizer E2E', function () {
  this.timeout(60000); // Increased timeout for E2E operations
  let driver: WebDriver;
  let workbench: Workbench;

  const assetsDir = path.resolve(process.cwd(), 'src/assets');
  const testFileName = 'TestObject.object-meta.xml';
  const testFilePath = path.join(assetsDir, testFileName);

  before(async () => {
    driver = VSBrowser.instance.driver;
    workbench = new Workbench();
  });

  after(async () => {
    // Cleanup: Close all editors
    await new EditorView().closeAllEditors();
  });

  it('should open visualizer from command palette for a metadata file', async () => {
    // 1. Open the test file
    await VSBrowser.instance.openResources(testFilePath);

    // Verify file is open
    const editorView = new EditorView();
    const titles = await editorView.getOpenEditorTitles();
    expect(titles).to.include(testFileName);

    // Wait for editor to settle
    await driver.sleep(2000);

    // 2. Invoke the "Show Visualizer" command
    // The command category is 'Visualization' and title is 'Show Visualizer'
    await workbench.executeCommand('Visualization: Show Visualizer');

    // 3. Wait for the Webview to load
    // The visualizer opens in a WebviewPanel with title 'Visualization'

    // Wait for the new tab to appear using a retry loop
    const editorViewAfterCommand = new EditorView();
    await driver.wait(
      async () => {
        try {
          const tabs = await editorViewAfterCommand.getOpenEditorTitles();
          return tabs.includes('Visualization');
        } catch {
          return false;
        }
      },
      10000,
      'Visualization tab did not appear'
    );

    const openTabs = await editorViewAfterCommand.getOpenEditorTitles();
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
    // 1. Open the test file
    await VSBrowser.instance.openResources(testFilePath);

    // Wait for editor to settle
    await driver.sleep(2000);

    // 2. Click the editor title action
    // "Show Visualizer" button should be present in the editor title area
    // Use retry loop for getAction as editor groups might be refreshing
    let action;
    await driver.wait(
      async () => {
        try {
          // Re-initialize EditorView to get fresh elements
          const freshView = new EditorView();
          action = await freshView.getAction('Show Visualizer');
          return action !== undefined;
        } catch {
          return false;
        }
      },
      10000,
      'Could not find "Show Visualizer" action button'
    );

    expect(action).to.not.equal(undefined);
    await action!.click();

    // 3. Wait for the Webview to load
    const editorViewAfterClick = new EditorView();
    await driver.wait(
      async () => {
        try {
          const tabs = await editorViewAfterClick.getOpenEditorTitles();
          return tabs.includes('Visualization');
        } catch {
          return false;
        }
      },
      10000,
      'Visualization tab did not appear after clicking button'
    );

    const openTabs = await editorViewAfterClick.getOpenEditorTitles();
    expect(openTabs).to.include('Visualization');
  });
});
