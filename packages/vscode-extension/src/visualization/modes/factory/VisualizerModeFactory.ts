/**
 * Copyright (c) 2025, salesforce.com, inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/
import { Logger } from 'salesforce-metadata-visualizer-core';
import { VisualizationMode } from '../../../types/VisualizationMode';
import { IVisualizerMode } from '../contracts/IVisualizerMode';
import { ProCodeVisualizerMode } from '../implementations/ProCodeVisualizerMode';
import { EasyVisualizerMode } from '../implementations/EasyVisualizerMode';

/**
 * Factory for managing visualization mode implementations
 *
 * Provides centralized registry of mode implementations and lookup functionality.
 * Supports custom mode registration for extensibility.
 *
 * @example
 * ```typescript
 * // Get a mode implementation
 * const mode = VisualizerModeFactory.getMode(VisualizationMode.PRO_CODE);
 *
 * // Register a custom mode
 * VisualizerModeFactory.registerMode(
 *   VisualizationMode.CUSTOM,
 *   new CustomVisualizerMode()
 * );
 * ```
 */
export class VisualizerModeFactory {
  private static modes = new Map<VisualizationMode, IVisualizerMode>();
  private static logger = new Logger('VisualizerModeFactory');

  static {
    // Register built-in modes
    VisualizerModeFactory.registerMode(VisualizationMode.PRO_CODE, new ProCodeVisualizerMode());
    VisualizerModeFactory.registerMode(VisualizationMode.EASY_MODE, new EasyVisualizerMode());
    VisualizerModeFactory.logger.info('Registered built-in visualization modes');
  }

  /**
   * Get the mode implementation for the specified mode
   * @param mode The visualization mode to get
   * @returns The mode implementation
   * @throws Error if no implementation is found
   */
  public static getMode(mode: VisualizationMode): IVisualizerMode {
    const modeImpl = VisualizerModeFactory.modes.get(mode);
    if (!modeImpl) {
      throw new Error(`No mode implementation found for: ${mode}`);
    }
    return modeImpl;
  }

  /**
   * Register a custom mode implementation
   *
   * This allows external extensions to add their own visualization modes.
   *
   * @param mode The visualization mode to register
   * @param modeImpl The mode implementation
   */
  public static registerMode(mode: VisualizationMode, modeImpl: IVisualizerMode): void {
    if (VisualizerModeFactory.modes.has(mode)) {
      VisualizerModeFactory.logger.warn(`Mode ${mode} is already registered. Overwriting.`);
    }
    VisualizerModeFactory.modes.set(mode, modeImpl);
    VisualizerModeFactory.logger.debug(`Registered mode: ${mode}`);
  }

  /**
   * Check if a mode is registered
   * @param mode The visualization mode to check
   * @returns `true` if registered, `false` otherwise
   */
  public static hasMode(mode: VisualizationMode): boolean {
    return VisualizerModeFactory.modes.has(mode);
  }

  /**
   * Get all registered modes
   * @returns Array of all registered visualization modes
   */
  public static getRegisteredModes(): VisualizationMode[] {
    return Array.from(VisualizerModeFactory.modes.keys());
  }
}
