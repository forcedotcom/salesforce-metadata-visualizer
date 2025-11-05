/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * SPDX-License-Identifier: BSD-3-Clause
 * For full license text, see the LICENSE file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 */

/**
 * VS Code-specific visualization modes
 *
 * These modes define how metadata visualizations are presented in VS Code.
 * Other platforms (CLI, Web) may have different display modes.
 */
export enum VisualizationMode {
  /**
   * Pro Code: Split view with XML editor + visualization panel side-by-side
   * Target Audience: Pro-code developers, admins who work with XML
   * Use Case: Edit XML while viewing real-time visualization
   * Layout: Side panel (ViewColumn.Beside)
   */
  PRO_CODE = 'proCode',

  /**
   * Easy Mode: Full-screen custom editor with immersive visual editing
   * Target Audience: Low-code users, admins who prefer visual interfaces
   * Use Case: Visual editing without dealing with XML directly
   * Layout: Custom editor replacing text editor (ViewColumn.Active)
   */
  EASY_MODE = 'easyMode',
}
