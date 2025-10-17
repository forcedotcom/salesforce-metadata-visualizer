/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the MIT License.
 **/

/**
 * Visualization Modes Module
 *
 * Exports all mode-related components for the Salesforce Metadata Visualizer Framework.
 *
 * Structure:
 * - contracts/: Core interfaces (IVisualizerMode, ChromeOptions)
 * - implementations/: Mode implementations (ProCodeVisualizerMode, EasyVisualizerMode)
 * - factory/: Mode factory for registry and lookup
 *
 * @module modes
 */

// Contracts
export * from './contracts/IVisualizerMode';
export * from './contracts/ChromeOptions';

// Factory
export * from './factory/VisualizerModeFactory';

// Implementations (re-exported for convenience)
export { ProCodeVisualizerMode } from './implementations/ProCodeVisualizerMode';
export { EasyVisualizerMode } from './implementations/EasyVisualizerMode';
