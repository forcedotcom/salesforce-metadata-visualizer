/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

/**
 * VS Code-specific preview modes
 *
 * These modes define how component previews are presented in VS Code.
 * Other platforms (CLI, Web) may have different display modes.
 */
export enum PreviewMode {
  /**
   * Pro Code: Split view with text editor + preview panel side-by-side
   * Target Audience: Pro-code developers
   * Use Case: Edit code while viewing live preview
   * Layout: Side panel (ViewColumn.Beside)
   */
  PRO_CODE = 'proCode',

  /**
   * Easy Mode: Full-screen custom editor with immersive preview
   * Target Audience: Low-code users, designers
   * Use Case: Full-screen preview without distractions
   * Layout: Custom editor replacing text editor (ViewColumn.Active)
   */
  EASY_MODE = 'easyMode',
}
