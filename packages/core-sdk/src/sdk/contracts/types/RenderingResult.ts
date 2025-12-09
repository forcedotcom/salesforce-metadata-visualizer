/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

/**
 * Rendering type supported by the framework
 */
export type RenderingType = 'react' | 'html';

/**
 * Result of plugin rendering
 */
export interface RenderingResult {
  /** Rendering type */
  type: RenderingType;

  /** Optional: Custom HTML (for 'html' type) */
  html?: string;
}
