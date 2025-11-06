/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import * as vscode from 'vscode';
import * as Handlebars from 'handlebars';
import templateSource from '../templates/proCodeMode.hbs?raw';
import { IPreviewMode } from '../contracts/IPreviewMode';
import { PreviewChromeOptions } from '../contracts/IPreviewMode';

/**
 * PRO_CODE mode implementation
 *
 * - Minimal chrome for maximum preview space
 * - Lightweight (doesn't retain state)
 * - Side-by-side with code editor
 */
export class ProCodePreviewMode implements IPreviewMode {
  applyChrome(previewUrl: string, options: PreviewChromeOptions): string {
    const {
      theme,
      componentName,
      filePath,
      customCss,
      customScripts,
      actions,
      externalDependencies,
    } = options;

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
      componentName,
      filePath,
      previewUrl,
      customCss,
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
      enableFindWidget: false,
    };
  }
}
