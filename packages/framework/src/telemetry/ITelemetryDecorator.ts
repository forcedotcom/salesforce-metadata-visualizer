/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

/**
 * Telemetry Decorator Interface
 *
 * Decorators enrich telemetry events with additional context before they are sent.
 * They implement the Decorator pattern to add properties/measurements without
 * modifying the call sites.
 *
 * Use cases:
 * - Add view mode to all events (sideBySide vs fullPane)
 * - Add command source context (commandPalette vs chat)
 * - Add experiment flags (A/B testing)
 * - Add user segment information
 * - Add session/correlation IDs
 *
 * Architecture:
 * - Decorators are registered with PluginManager
 * - Applied in order before sending each event
 * - Can modify properties and measurements dictionaries
 * - Should be lightweight (called for every event)
 *
 * @example ViewModeDecorator
 * ```typescript
 * class ViewModeDecorator implements ITelemetryDecorator {
 *   private currentMode: string = 'unknown';
 *
 *   setViewMode(mode: string) {
 *     this.currentMode = mode;
 *   }
 *
 *   decorate(eventName: string, properties: Record<string, string>, measurements: Record<string, number>): void {
 *     properties['viewMode'] = this.currentMode;
 *   }
 * }
 *
 * // Usage
 * const decorator = new ViewModeDecorator();
 * pluginManager.registerTelemetryDecorator(decorator);
 * decorator.setViewMode('sideBySide'); // All subsequent events will include viewMode
 * ```
 */
export interface ITelemetryDecorator {
  /**
   * Decorate a telemetry event with additional context
   *
   * This method is called before each telemetry event is sent.
   * Decorators can add or modify properties and measurements.
   *
   * Guidelines:
   * - Be lightweight (called for every event)
   * - Don't throw exceptions (they're caught and logged)
   * - Only add relevant context (conditional logic is fine)
   * - Use consistent property names across decorators
   *
   * @param eventName - Name of the event being sent (for conditional logic)
   * @param properties - String properties dictionary (mutate to add context)
   * @param measurements - Numeric measurements dictionary (mutate to add metrics)
   *
   * @example Conditional decoration
   * ```typescript
   * decorate(eventName: string, properties: Record<string, string>, measurements: Record<string, number>): void {
   *   // Only add to visualization events
   *   if (eventName.startsWith('visualization')) {
   *     properties['viewMode'] = this.currentMode;
   *   }
   * }
   * ```
   */
  decorate(
    eventName: string,
    properties: Record<string, string>,
    measurements: Record<string, number>
  ): void;
}
