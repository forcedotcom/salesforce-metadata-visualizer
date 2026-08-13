/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

/**
 * Plugin metadata information
 *
 * Contains identifying and descriptive information about a plugin.
 */
export interface MetadataPluginInfo {
  /**
   * Unique identifier for the plugin.
   * Must match the plugin folder name (e.g., 'object' for plugins/object/, 'flow' for plugins/flow/).
   */
  id: string;

  /** Display name */
  name: string;

  /**
   * VS Code settings display name
   * If not provided, falls back to `name`
   */
  displayName?: string;

  /** Description */
  description?: string;

  /** Team/author */
  author: string;

  /** File patterns this plugin handles */
  filePatterns: string[];

  /**
   * Priority for plugin selection when multiple plugins can handle the same file
   * Higher values = higher priority
   * Default: 0
   */
  priority?: number;

  /**
   * Whether this plugin is enabled by default in VS Code settings
   * If not specified, defaults to true
   */
  defaultEnabled?: boolean;

  /**
   * Whether this plugin is reached only by id via in-memory rendering, never by file path.
   *
   * When `true`, the plugin opts out of file-path selection entirely: it is never
   * matched against a file's extension and is invoked only through
   * `VisualizationEngine.visualizeData(raw, pluginId)`. Because such a plugin
   * handles no files, the framework exempts it from the usual non-empty
   * `filePatterns` requirement, so it may (and should) ship `filePatterns: []`.
   *
   * A `payloadOnly` plugin must implement {@link IMetadataParser.parseContent} —
   * without it the plugin has no way to render its payload, and
   * `visualizeData` returns a `VisualizeOutcome` with a populated `error` at
   * call time.
   *
   * Defaults to `false`/absent — ordinary file-handling plugins never set it and
   * are unaffected.
   */
  payloadOnly?: boolean;

  /**
   * Trusted external sources for CSP directives.
   * Allows plugins to declare CDN sources needed for external scripts, styles, or network requests.
   *
   * Security: Only HTTPS URLs are permitted. Non-HTTPS sources are filtered out.
   *
   * Example usage (Flow/Object plugins loading Mermaid from CDN):
   * ```typescript
   * trustedSources: {
   *   scripts: ['https://cdn.jsdelivr.net'],  // Allows: document.createElement('script').src = 'https://cdn.jsdelivr.net/npm/mermaid@10/...'
   * }
   * ```
   *
   * Plugins without trustedSources get strict CSP with no external script/network access.
   */
  trustedSources?: {
    /** HTTPS URLs to add to CSP script-src directive (e.g., 'https://cdn.jsdelivr.net') */
    scripts?: string[];
    /** HTTPS URLs to add to CSP style-src directive (e.g., 'https://fonts.googleapis.com') */
    styles?: string[];
    /** HTTPS URLs to add to CSP connect-src directive (e.g., 'https://api.example.com') */
    connect?: string[];
  };
}
