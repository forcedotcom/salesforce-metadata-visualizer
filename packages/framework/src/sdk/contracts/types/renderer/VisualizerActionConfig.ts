/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the MIT License.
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
