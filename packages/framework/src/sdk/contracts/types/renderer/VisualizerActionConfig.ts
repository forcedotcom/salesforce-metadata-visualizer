/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import { VisualizerAction } from './VisualizerAction';

/**
 * Configuration for visualizer actions
 *
 * Organizes actions by placement (header/footer).
 */
export interface VisualizerActionConfig {
  /** Actions to display in the header */
  headerActions: VisualizerAction[];

  /** Actions to display in the footer */
  footerActions: VisualizerAction[];
}
