/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import { ITelemetryDecorator, ITelemetryProvider } from 'salesforce-metadata-visualizer-core';

/**
 * View Mode Decorator
 *
 * Enriches all telemetry events with the current visualization view mode.
 * Also tracks view mode changes and their durations for engagement metrics.
 *
 * View Modes:
 * - 'sideBySide': Split view with code editor and visualization
 * - 'fullPane': Full-screen visualization without code editor
 * - 'unknown': Default state before mode is set
 *
 * Telemetry Properties Added:
 * - viewMode: Current visualization mode (all events)
 *
 * Events Sent:
 * - visualization.view_toggled: When user switches view modes
 *   Properties: { viewMode, previousViewMode }
 *   Measurements: { timeInPreviousMode } (ms)
 *
 * @example Usage
 * ```typescript
 * const decorator = new ViewModeDecorator(telemetryProvider);
 * pluginManager.registerTelemetryDecorator(decorator);
 *
 * // User switches to full pane mode
 * decorator.setViewMode('fullPane'); // Sends view_toggled event
 *
 * // All subsequent telemetry events include viewMode='fullPane'
 * ```
 */
export class ViewModeDecorator implements ITelemetryDecorator {
  /**
   * Current view mode
   * Default: 'unknown' until explicitly set
   */
  private currentMode: string = 'unknown';

  /**
   * Previous view mode (for tracking switches)
   */
  private previousMode: string = 'unknown';

  /**
   * Timestamp when current mode was activated (for duration tracking)
   */
  private modeStartTime: number = Date.now();

  /**
   * Telemetry provider for sending view mode change events
   */
  private telemetryProvider?: ITelemetryProvider;

  /**
   * Create a new ViewModeDecorator
   *
   * @param telemetryProvider - Optional telemetry provider for sending mode change events
   */
  constructor(telemetryProvider?: ITelemetryProvider) {
    this.telemetryProvider = telemetryProvider;
  }

  /**
   * Set the current view mode
   *
   * This method should be called whenever the user switches visualization modes.
   * It automatically sends a telemetry event tracking the mode change and duration.
   *
   * @param mode - New view mode ('sideBySide' | 'fullPane')
   */
  public setViewMode(mode: string): void {
    // Calculate time spent in previous mode
    const now = Date.now();
    const timeInPreviousMode = now - this.modeStartTime;

    // Update mode tracking
    this.previousMode = this.currentMode;
    this.currentMode = mode;
    this.modeStartTime = now;

    // Send telemetry event for mode change (if provider is available)
    if (this.telemetryProvider && this.telemetryProvider.isTelemetryEnabled()) {
      this.telemetryProvider.sendEvent(
        'visualization.view_toggled',
        {
          viewMode: this.currentMode,
          previousViewMode: this.previousMode,
        },
        {
          timeInPreviousMode: timeInPreviousMode,
        }
      );
    }
  }

  /**
   * Get the current view mode
   *
   * @returns Current view mode
   */
  public getViewMode(): string {
    return this.currentMode;
  }

  /**
   * Decorate telemetry event with current view mode
   *
   * Called automatically by PluginManager before sending each event.
   * Adds 'viewMode' property to all telemetry events.
   *
   * @param _eventName - Event name (unused, but required by interface)
   * @param properties - Properties dictionary to enrich
   * @param _measurements - Measurements dictionary (unused)
   */
  public decorate(
    _eventName: string,
    properties: Record<string, string>,
    _measurements: Record<string, number>
  ): void {
    // Add current view mode to all events
    properties['viewMode'] = this.currentMode;
  }

  /**
   * Reset the decorator to initial state
   *
   * Useful for testing or extension deactivation.
   */
  public reset(): void {
    this.currentMode = 'unknown';
    this.previousMode = 'unknown';
    this.modeStartTime = Date.now();
  }
}
