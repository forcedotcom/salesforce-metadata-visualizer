/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import { IPlatformContext } from '../../../abstractions';
import { RuntimeConfig, ServerInfo, PreviewOptions, FileWatcher } from '../types/runtime';
import { IPreviewCliAdapter } from '../cli';

/**
 * Generic interface for component runtime environments
 *
 * Represents a runtime environment that can run and preview components
 * (e.g., LWR for LWC, Vite for React). Each runtime manages its own
 * development server and provides preview URLs.
 *
 * **Key Responsibilities**:
 * - Start/stop development servers
 * - Generate preview URLs for components
 * - Monitor server health
 * - Handle file synchronization
 * - Manage server lifecycle
 * - Optional: Provide CLI adapter for SF CLI integration
 */
export interface IComponentRuntime<TData = any> {
  /**
   * Unique identifier for this runtime (e.g., 'lwc', 'react')
   */
  readonly id: string;

  /**
   * Display name for this runtime (e.g., 'Lightning Web Runtime', 'React Dev Server')
   */
  readonly name: string;

  /**
   * Default port for the development server
   *
   * This is the port that the dev server will attempt to use by default.
   * The actual port used may differ if this port is already in use.
   *
   * @example
   * - React (Vite): 3000
   * - LWC (LWR): 3333
   */
  readonly defaultPort: number;

  /**
   * Optional CLI adapter for SF CLI integration
   *
   * If present, enables the runtime to be used with the `sf start preview` command.
   * The CLI adapter provides the shell commands needed to start the dev server
   * from a terminal context.
   *
   * This is optional because:
   * - Some runtimes may only support programmatic use (e.g., embedded servers)
   * - Allows graceful feature detection
   *
   * @example
   * ```typescript
   * class ReactRuntime implements IComponentRuntime<ReactComponent> {
   *   readonly id = 'react';
   *   readonly name = 'React Dev Server';
   *   readonly defaultPort = 3000;
   *   readonly cliAdapter = new ReactCliAdapter();
   *   // ... other methods
   * }
   * ```
   */
  readonly cliAdapter?: IPreviewCliAdapter;

  /**
   * Check if this runtime can preview the given file path
   *
   * @param filePath - Path to the file to check
   * @returns true if this runtime can preview the file
   */
  canPreview(filePath: string): boolean;

  /**
   * Initialize the runtime with platform context
   *
   * Called once when the runtime is first loaded. Use this to set up
   * any initial configuration or resources.
   *
   * @param context - Platform context for accessing platform services
   */
  initialize(context: IPlatformContext): Promise<void>;

  /**
   * Dispose resources and cleanup
   *
   * Called when the runtime is being unloaded. Should stop any running
   * servers and clean up resources.
   */
  dispose(): void;

  /**
   * Start the development server
   *
   * Starts the development server for this runtime. The server should
   * be ready to serve component previews after this method completes.
   *
   * @param config - Configuration for starting the server
   * @returns Information about the started server
   */
  startServer(config: RuntimeConfig): Promise<ServerInfo>;

  /**
   * Stop the development server
   *
   * Stops the development server and cleans up associated resources.
   */
  stopServer(): Promise<void>;

  /**
   * Generate preview URL for a component
   *
   * Creates a URL that can be used to preview the component in a browser
   * or webview. The component should be loaded and ready at this URL.
   *
   * @param componentData - Parsed component data
   * @param options - Optional preview configuration
   * @returns URL for previewing the component
   */
  generatePreviewUrl(componentData: TData, options?: PreviewOptions): Promise<string>;

  /**
   * Sync component files to the server
   *
   * Ensures the component files are synchronized with the development server.
   * This may involve copying files, triggering rebuilds, or updating module
   * registrations.
   *
   * @param componentData - Parsed component data
   */
  syncComponent(componentData: TData): Promise<void>;

  /**
   * Watch component files for changes
   *
   * Sets up file watching for the component and triggers callbacks when
   * files change. Used for hot reload functionality.
   *
   * @param componentData - Parsed component data
   * @param onChange - Callback when a file changes
   * @returns File watcher instance that can be disposed
   */
  watchFiles(componentData: TData, onChange: (filePath: string) => void): Promise<FileWatcher>;

  /**
   * Check server health
   *
   * Verifies that the server is running and responding. Used for health
   * monitoring and connection recovery.
   *
   * @returns true if server is healthy, false otherwise
   */
  checkHealth(): Promise<boolean>;
}
