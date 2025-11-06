/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import { Logger } from 'salesforce-metadata-visualizer-core';
import { PreviewMode } from '../../../types/PreviewMode';
import { IPreviewMode } from '../contracts/IPreviewMode';
import { ProCodePreviewMode } from '../implementations/ProCodePreviewMode';
import { EasyPreviewMode } from '../implementations/EasyPreviewMode';

/**
 * Factory for managing preview mode implementations
 *
 * Provides centralized registry of mode implementations and lookup functionality.
 * Supports custom mode registration for extensibility.
 */
export class PreviewModeFactory {
  private static modes = new Map<PreviewMode, IPreviewMode>();
  private static logger = new Logger('PreviewModeFactory');

  static {
    // Register built-in modes
    PreviewModeFactory.registerMode(PreviewMode.PRO_CODE, new ProCodePreviewMode());
    PreviewModeFactory.registerMode(PreviewMode.EASY_MODE, new EasyPreviewMode());
    PreviewModeFactory.logger.info('Registered built-in preview modes');
  }

  /**
   * Get the mode implementation for the specified mode
   * @param mode The preview mode to get
   * @returns The mode implementation
   * @throws Error if no implementation is found
   */
  public static getMode(mode: PreviewMode): IPreviewMode {
    const modeImpl = PreviewModeFactory.modes.get(mode);
    if (!modeImpl) {
      throw new Error(`No mode implementation found for: ${mode}`);
    }
    return modeImpl;
  }

  /**
   * Register a custom mode implementation
   *
   * This allows external extensions to add their own preview modes.
   *
   * @param mode The preview mode to register
   * @param modeImpl The mode implementation
   */
  public static registerMode(mode: PreviewMode, modeImpl: IPreviewMode): void {
    if (PreviewModeFactory.modes.has(mode)) {
      PreviewModeFactory.logger.warn(`Mode ${mode} is already registered. Overwriting.`);
    }
    PreviewModeFactory.modes.set(mode, modeImpl);
    PreviewModeFactory.logger.debug(`Registered mode: ${mode}`);
  }

  /**
   * Check if a mode is registered
   * @param mode The preview mode to check
   * @returns `true` if registered, `false` otherwise
   */
  public static hasMode(mode: PreviewMode): boolean {
    return PreviewModeFactory.modes.has(mode);
  }

  /**
   * Get all registered modes
   * @returns Array of all registered preview modes
   */
  public static getRegisteredModes(): PreviewMode[] {
    return Array.from(PreviewModeFactory.modes.keys());
  }
}
