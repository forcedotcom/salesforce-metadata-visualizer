/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/
import * as assert from 'assert';
import * as vscode from 'vscode';

suite('Extension Test Suite', () => {
  vscode.window.showInformationMessage('Start all tests.');

  test('Extension should be present', () => {
    assert.ok(vscode.extensions.getExtension('salesforce.salesforce-metadata-visualizer-vscode'));
  });

  test('Extension should activate', async () => {
    const extension = vscode.extensions.getExtension(
      'salesforce.salesforce-metadata-visualizer-vscode'
    );
    if (extension) {
      await extension.activate();
      assert.strictEqual(extension.isActive, true);
    }
  });

  test('Commands should be registered', async () => {
    const commands = await vscode.commands.getCommands(true);

    assert.ok(commands.includes('salesforce-metadata.showVisualizer'));
    assert.ok(commands.includes('salesforce-metadata.listPlugins'));
    assert.ok(commands.includes('salesforce-metadata.refreshVisualizer'));
    assert.ok(commands.includes('salesforce-metadata.closeVisualizerPanel'));
    assert.ok(commands.includes('salesforce-metadata.reloadPlugins'));
  });
});
