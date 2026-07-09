/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

/**
 * Extended metadata information extracted from a Salesforce metadata file.
 * Provides human-readable labels and other display-friendly properties.
 */
export interface MetadataFileInfo {
  /**
   * Human-readable label from the metadata file.
   *
   * Examples:
   *  - CustomObject: <label> element value ("Governance Event")
   *  - FlexiPage: <label> element value ("Account Record Page")
   *  - Fallback: filename without extension
   */
  readonly label?: string;

  /**
   * Plural label (for objects that support it).
   * CustomObject: <pluralLabel> element value
   */
  readonly pluralLabel?: string;
}
