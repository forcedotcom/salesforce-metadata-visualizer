/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the MIT License.
 **/

/**
 * Action that can be performed on the visualization
 *
 * Represents an action button or menu item in the UI.
 */
export interface VisualizerAction {
  /** Unique identifier for the action */
  id: string;

  /** Display label */
  label: string;

  /** Icon (emoji or icon identifier) */
  icon?: string;

  /** Tooltip text */
  tooltip?: string;

  /** Visual variant/style of the button */
  variant?: 'primary' | 'secondary' | 'danger';

  /** Modes in which this action should be visible */
  visibleInModes?: string[]; // Using string[] to support custom modes

  /** Where to place this action */
  placement?: 'header' | 'footer';

  /**
   * Handler function called when action is triggered
   * Receives visualization context for accessing file, theme, config, etc.
   */
  handler: (context: any) => Promise<void>; // Using any for now to avoid circular deps
}
