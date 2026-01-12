/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

/**
 * Version information collected by framework
 *
 * This type represents API version sources that the framework collects
 * from project-level configuration files. Individual parsers decide which
 * version to use and can also extract file-level versions themselves.
 */
export interface VersionInfo {
  /**
   * API version from package.xml <version> tag (if present)
   */
  packageVersion?: string;

  /**
   * API version from sfdx-project.json sourceApiVersion (if present)
   */
  sourceApiVersion?: string;
}
