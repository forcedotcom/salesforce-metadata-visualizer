/**
 * Copyright (c) 2025, salesforce.com, inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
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
