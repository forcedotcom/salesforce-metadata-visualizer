/**
 * Copyright (c) 2025, salesforce.com, inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/
import * as vscode from 'vscode';
import * as Handlebars from 'handlebars';
import templateSource from '../templates/easyMode.hbs?raw';
import { IVisualizerMode } from '../contracts/IVisualizerMode';
import { ChromeOptions } from '../contracts/ChromeOptions';

/**
 * EASY_MODE implementation
 *
 * Target: Low-code users, admins who prefer visual interfaces
 * Layout: Full-screen with rich chrome for immersive editing
 * ViewColumn: Active (replaces editor)
 *
 * Characteristics:
 * - Rich header with file info
 * - Full toolbar with visual editing controls
 * - Footer with action buttons
 * - Retains state for editing workflow
 * - Spacious layout with centered content
 *
 * Status: Architectural scaffolding (full implementation is TODO)
 */
export class EasyVisualizerMode implements IVisualizerMode {
  applyChrome(pluginHTML: string, options: ChromeOptions): string {
    const {
      theme,
      pluginName,
      filePath,
      enableModeToggle,
      customCss,
      customScripts,
      actions,
      externalDependencies,
    } = options;

    // Filter actions for easyMode
    const headerActions =
      actions?.headerActions?.filter(
        (action) => !action.visibleInModes || action.visibleInModes.includes('easyMode')
      ) || [];
    const footerActions =
      actions?.footerActions?.filter(
        (action) => !action.visibleInModes || action.visibleInModes.includes('easyMode')
      ) || [];

    const template = Handlebars.compile(templateSource);
    return template({
      theme,
      pluginName,
      filePath,
      enableModeToggle,
      customCss,
      customScripts,
      pluginHTML,
      headerActions,
      footerActions,
      externalDependencies: externalDependencies || {
        preconnects: [],
        stylesheets: [],
        scripts: [],
      },
    });
  }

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
