/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

/**
 * Telemetry Module
 *
 * Platform-agnostic telemetry interfaces and utilities for the metadata visualizer framework.
 *
 * Exports:
 * - ITelemetryProvider: Core interface for sending telemetry
 * - NoOpTelemetryProvider: Silent implementation for testing/disabled telemetry
 * - ITelemetryDecorator: Interface for enriching events with context
 * - TelemetryEvents: Standardized event names
 * - TelemetryPropertyKeys: Standardized property keys
 * - TelemetryMeasurementKeys: Standardized measurement keys
 * - PerformanceTimer: High-resolution timing utility
 */

export { ITelemetryProvider, NoOpTelemetryProvider } from './ITelemetryProvider';
export { ITelemetryDecorator } from './ITelemetryDecorator';
export { TelemetryEvents, TelemetryPropertyKeys, TelemetryMeasurementKeys } from './TelemetryEvent';
export { PerformanceTimer } from './PerformanceTimer';
