/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

/**
 * Represents an entry in the edit history
 * Used for undo/redo functionality
 */
export interface EditHistoryEntry {
  /**
   * Timestamp of the edit
   */
  timestamp: Date;

  /**
   * Description of the change
   */
  description: string;

  /**
   * The state before this change
   */
  previousState: any;

  /**
   * The state after this change
   */
  currentState: any;

  /**
   * User who made the change (if available)
   */
  user?: string;

  /**
   * Additional metadata about the edit
   */
  metadata?: {
    [key: string]: any;
  };
}
