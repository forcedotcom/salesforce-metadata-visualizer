/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import * as vscode from 'vscode';
import * as Handlebars from 'handlebars';
import templateSource from '../templates/easyMode.hbs?raw';
import { IPreviewMode } from '../contracts/IPreviewMode';
import { PreviewChromeOptions } from '../contracts/IPreviewMode';

/**
 * EASY_MODE implementation
 *
 * Target: Low code users, designers who prefer visual interfaces
 * Layout: Full screen with rich chrome for immersive preview
 * ViewColumn: Active (replaces editor)
 *
 * Characteristics:
 * - Rich header with component info
 * - Full-screen iframe for maximum preview space
 * - Retains state for smooth preview experience
 * - Spacious layout with centered content
 */
export class EasyPreviewMode implements IPreviewMode {
  applyChrome(previewUrl: string, options: PreviewChromeOptions): string {
    const {
      theme,
      componentName,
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
      componentName,
      filePath,
      previewUrl,
      enableModeToggle,
      customCss,
      customScripts,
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
      retainContextWhenHidden: true, // Keep state for smooth preview experience
      enableFindWidget: false,
    };
  }
}
