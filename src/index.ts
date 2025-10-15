/**
 * Main extension exports
 * 
 * This file is for the extension itself.
 * For SDK exports, use: import { ... } from '@salesforce/metadata-visualizer-extension/sdk'
 */

// Re-export SDK for convenience
export * from './sdk';

// Export framework components for external extensions (like Einstein GPT)
export { PreviewManager } from './framework/PreviewManager';
export { PluginManager } from './framework/PluginManager';
export { PluginDiscovery } from './framework/PluginDiscovery';
export { initializeVisualizer, VisualizerContext } from './framework/VisualizerInitializer';

// Export editor interfaces for external extensions
export { MetadataEditorPlugin } from './editors/PluginTypes'

// Extension information
export const EXTENSION_ID = 'salesforce-metadata-visualizer';
export const EXTENSION_VERSION = '2.0.0';
