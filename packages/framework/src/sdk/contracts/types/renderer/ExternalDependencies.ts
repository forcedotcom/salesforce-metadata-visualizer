/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the MIT License.
 **/

/**
 * External dependencies for renderer
 *
 * Defines third-party scripts, stylesheets, and preconnects needed for rendering.
 */
export interface ExternalDependencies {
  preconnects: Array<{ href: string; crossorigin?: boolean }>;
  stylesheets: string[];
  scripts: string[];
}
