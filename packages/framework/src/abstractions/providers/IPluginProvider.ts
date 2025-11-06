/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the MIT License.
 **/

import { IVisualizerPluginProvider } from './IVisualizerPluginProvider';
import { IPreviewerPluginProvider } from './IPreviewerPluginProvider';

/**
 * Union type for plugin providers (deprecated)
 *
 * @deprecated This union type is no longer used. IPlatformContext now uses separate
 * optional properties: `visualizerPluginProvider?: IVisualizerPluginProvider` and
 * `previewerPluginProvider?: IPreviewerPluginProvider`.
 *
 * Kept for backward compatibility and documentation purposes only.
 *
 * @see IPlatformContext for the new approach
 */
export type IPluginProvider = IVisualizerPluginProvider | IPreviewerPluginProvider;
