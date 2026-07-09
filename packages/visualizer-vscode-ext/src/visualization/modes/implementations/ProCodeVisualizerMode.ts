/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/
import * as vscode from 'vscode';
import { IVisualizerMode } from '../contracts/IVisualizerMode';

/**
 * PRO_CODE mode implementation
 *
 * - Minimal chrome for maximum content space
 * - Lightweight (doesn't retain state)
 * - Side-by-side with XML editor
 */
export class ProCodeVisualizerMode implements IVisualizerMode {
  getViewColumn(): vscode.ViewColumn {
    return vscode.ViewColumn.Beside; // Side panel
  }

  getPanelOptions(): vscode.WebviewPanelOptions {
    return {
      retainContextWhenHidden: false, // Lightweight, don't keep state
      enableFindWidget: true,
    };
  }
}
