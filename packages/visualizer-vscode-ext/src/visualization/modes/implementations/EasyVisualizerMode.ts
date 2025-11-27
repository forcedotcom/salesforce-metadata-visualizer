/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/
import * as vscode from 'vscode';
import { IVisualizerMode } from '../contracts/IVisualizerMode';

/**
 * EASY_MODE implementation
 *
 * Target: Low code users, admins who prefer visual interfaces
 * Layout: Full screen with rich chrome for immersive editing
 * ViewColumn: Active (replaces editor)
 *
 * Characteristics:
 * - Retains state for editing workflow
 * - Spacious layout with centered content
 */
export class EasyVisualizerMode implements IVisualizerMode {
  getViewColumn(): vscode.ViewColumn {
    return vscode.ViewColumn.Active; // Replace editor
  }

  getPanelOptions(): vscode.WebviewPanelOptions {
    return {
      retainContextWhenHidden: true, // Keep state for editing workflow
      enableFindWidget: false,
    };
  }
}
