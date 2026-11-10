/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

/**
 * Host-side relay for the iframe TELEMETRY_EVENT message.
 *
 * The iframe is host-agnostic: it emits the same events whether it runs in VS
 * Code, Builder Central or any other embedder. Each host turns those events into
 * analytics by passing the received payload to `relayTelemetryEvent` with its own
 * `ITelemetry`-shaped sink, so the rules (rate limit, strict validation, host
 * attribution that the iframe cannot override) live here in tested code instead of
 * being re-implemented per host.
 *
 * Node-safe and free of `window`, so any host runtime can import it.
 */

import type { ITelemetry } from '../../abstractions/services/ITelemetry.js';
import { parseTelemetryEvent } from './telemetryEvents.js';

/** The part of `ITelemetry` the relay needs. */
export type TelemetrySink = Pick<ITelemetry, 'sendEvent'>;

export type RelayResult = 'forwarded' | 'invalid' | 'rate_limited';

/**
 * Sliding-window rate limiter. A host creates one per render target (VS Code) or
 * per iframe (browser hosts) so a misbehaving page cannot flood the sink.
 *
 * The default of 300 per minute leaves room for the worst-case selection flush,
 * which emits one bucket per (add/remove, element type) pair, plus the
 * select-mode and abandon events around it. A single iframe renders one plugin,
 * so a real flush is well below the worst case; the headroom covers a few flushes
 * inside one window (leaving select mode, page hide, the 20 second timer).
 */
export class TelemetryRateLimiter {
  private readonly timestamps: number[] = [];

  constructor(
    private readonly maxEvents: number = 300,
    private readonly windowMs: number = 60_000,
    private readonly now: () => number = Date.now
  ) {}

  /** Returns false once the budget for the current window is spent. */
  tryAcquire(): boolean {
    const now = this.now();
    const windowStart = now - this.windowMs;
    while (this.timestamps.length > 0 && this.timestamps[0] <= windowStart) {
      this.timestamps.shift();
    }
    if (this.timestamps.length >= this.maxEvents) {
      return false;
    }
    this.timestamps.push(now);
    return true;
  }
}

export interface RelayTelemetryOptions {
  /** Where validated events go, typically the host's `ITelemetry`. */
  sink: TelemetrySink;
  /**
   * Properties the host derives from its own state (for example `pluginId`).
   * Spread last, so a host value always wins over anything from the iframe.
   */
  hostProperties: Record<string, string>;
  /** Rate limit applied before the payload is parsed. Hosts should pass one. */
  limiter?: TelemetryRateLimiter;
}

/**
 * Validates an iframe TELEMETRY_EVENT payload and forwards it to the host's sink.
 *
 * Order: rate limit, then `parseTelemetryEvent`, then
 * `sink.sendEvent(name, { ...properties, ...hostProperties }, measurements)`.
 * Never throws: a sink that throws is swallowed and reported as `'invalid'`. The
 * relay does not log; the caller decides what to log from the result. Never echo
 * anything back to the iframe.
 */
export function relayTelemetryEvent(payload: unknown, options: RelayTelemetryOptions): RelayResult {
  try {
    if (options.limiter && !options.limiter.tryAcquire()) {
      return 'rate_limited';
    }
    const event = parseTelemetryEvent(payload);
    if (!event) {
      return 'invalid';
    }
    options.sink.sendEvent(
      event.name,
      { ...event.properties, ...options.hostProperties },
      event.measurements
    );
    return 'forwarded';
  } catch {
    return 'invalid';
  }
}
