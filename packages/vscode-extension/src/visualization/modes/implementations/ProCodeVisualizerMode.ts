/**
 * Copyright (c) 2025, salesforce.com, inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/
import * as vscode from 'vscode';
import * as Handlebars from 'handlebars';
import templateSource from '../templates/proCodeMode.hbs?raw';
import { IVisualizerMode } from '../contracts/IVisualizerMode';
import { ChromeOptions } from '../contracts/ChromeOptions';

/**
 * PRO_CODE mode implementation
 *
 * Target: Pro-code developers who work with XML
 * Layout: Compact side panel with minimal chrome
 * ViewColumn: Beside (doesn't replace editor)
 *
 * Characteristics:
 * - Minimal chrome for maximum content space
 * - Lightweight (doesn't retain state)
 * - Side-by-side with XML editor
 * - Clean, distraction-free visualization
 */
export class ProCodeVisualizerMode implements IVisualizerMode {
  applyChrome(pluginHTML: string, options: ChromeOptions): string {
    const { theme, pluginName, customCss, customScripts, actions, externalDependencies } = options;

    // Filter actions for proCode mode
    const headerActions =
      actions?.headerActions?.filter(
        (action) => !action.visibleInModes || action.visibleInModes.includes('proCode')
      ) || [];
    const footerActions =
      actions?.footerActions?.filter(
        (action) => !action.visibleInModes || action.visibleInModes.includes('proCode')
      ) || [];

    const template = Handlebars.compile(templateSource);

    const html = template({
      theme,
      pluginName,
      customCss,
      pluginHTML,
      headerActions,
      footerActions,
      customScripts: customScripts || '',
      externalDependencies: externalDependencies || {
        preconnects: [],
        stylesheets: [],
        scripts: [],
      },
    });

    return html;
  }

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
