/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

/**
 * External dependencies for renderer
 *
 * Defines third-party scripts, stylesheets, and preconnects needed for rendering.
 */
export interface ExternalDependencies {
  scripts: string[];
  stylesheets: string[];
  preconnects: Array<{ href: string; crossorigin?: boolean }>;
}
