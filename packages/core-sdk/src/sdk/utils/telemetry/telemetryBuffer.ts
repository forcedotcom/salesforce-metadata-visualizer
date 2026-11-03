/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

/**
 * Iframe-side telemetry buffer: aggregate counts in memory, then flush one
 * TELEMETRY_EVENT per non-zero bucket.
 *
 * Counts are flushed on `pagehide`, on `visibilitychange` to hidden, when the
 * vibe-edit hook asks for it (leaving select mode), and a short time after the
 * first pending count. The timer matters because a host can replace the iframe
 * and stamp the next render before the old page's `pagehide` flush arrives, and
 * the host drops messages from a superseded render. React unmount cleanup is not
 * relied on: a host removes the iframe without running it.
 *
 * Fire-and-forget: nothing here throws, logs, retries or blocks the UI.
 */

import { sendTelemetryToHost } from '../HostCommunicationUtils.js';
import {
  MAX_TELEMETRY_COUNT,
  TELEMETRY_SCHEMA_VERSION,
  type TelemetryEventName,
  type TelemetryEventPayload,
} from './telemetryEvents.js';

/** The slice of `window` / `document` the page-lifecycle flush needs. */
interface LifecycleTarget {
  addEventListener(type: string, listener: () => void): void;
}
interface LifecycleDocument extends LifecycleTarget {
  visibilityState?: string;
}

interface Bucket {
  name: TelemetryEventName;
  properties: Record<string, string>;
  count: number;
}

function bucketKey(name: string, properties: Record<string, string>): string {
  const parts = Object.keys(properties)
    .sort()
    .map((key) => `${key}=${properties[key]}`);
  return `${name}|${parts.join('&')}`;
}

/** How long a count may sit in the default buffer before it is flushed on its own. */
const DEFAULT_FLUSH_DELAY_MS = 20_000;

export class TelemetryBuffer {
  private readonly buckets = new Map<string, Bucket>();
  private lifecycleAttached = false;
  private flushTimer: ReturnType<typeof setTimeout> | undefined;

  /**
   * @param send Delivers one validated-shape payload (never throws into the buffer).
   * @param flushDelayMs When above 0, pending counts are flushed this long after
   *   the first `add`. 0 (the default) leaves flushing to the explicit triggers.
   */
  constructor(
    private readonly send: (payload: TelemetryEventPayload) => void,
    private readonly flushDelayMs: number = 0
  ) {}

  /**
   * Add `n` to the bucket for (name, properties). Counts cap at
   * `MAX_TELEMETRY_COUNT`, the largest value the host validator accepts.
   */
  add(name: TelemetryEventName, properties: Record<string, string>, n: number = 1): void {
    const increment = Math.floor(n);
    if (!Number.isFinite(increment) || increment <= 0) {
      return;
    }
    this.scheduleFlush();
    const key = bucketKey(name, properties);
    const bucket = this.buckets.get(key);
    if (bucket) {
      bucket.count = Math.min(MAX_TELEMETRY_COUNT, bucket.count + increment);
    } else {
      this.buckets.set(key, {
        name,
        properties: { ...properties },
        count: Math.min(MAX_TELEMETRY_COUNT, increment),
      });
    }
  }

  /**
   * Emit one message per non-zero bucket, then clear. With a `name`, only that
   * event's buckets are flushed. A second flush with no new `add` sends nothing.
   */
  flush(name?: TelemetryEventName): void {
    if (name === undefined) {
      this.cancelScheduledFlush();
    }
    const flushed: Bucket[] = [];
    for (const [key, bucket] of this.buckets) {
      if (name === undefined || bucket.name === name) {
        flushed.push(bucket);
        this.buckets.delete(key);
      }
    }
    for (const bucket of flushed) {
      this.dispatch({
        schemaVersion: TELEMETRY_SCHEMA_VERSION,
        name: bucket.name,
        properties: bucket.properties,
        measurements: { count: bucket.count },
      });
    }
  }

  /** Send one event immediately, without aggregation (select-mode transitions, abandon). */
  emitNow(
    name: TelemetryEventName,
    properties: Record<string, string>,
    measurements: Record<string, number> = {}
  ): void {
    this.dispatch({
      schemaVersion: TELEMETRY_SCHEMA_VERSION,
      name,
      properties: { ...properties },
      measurements: { ...measurements },
    });
  }

  /**
   * Flush on `pagehide` and on `visibilitychange` to hidden. Idempotent per
   * buffer, and a no-op where there is no `window` / `document`.
   */
  attachPageLifecycle(win?: LifecycleTarget, doc?: LifecycleDocument): void {
    if (this.lifecycleAttached) {
      return;
    }
    this.lifecycleAttached = true;
    try {
      win?.addEventListener('pagehide', () => this.flush());
      doc?.addEventListener('visibilitychange', () => {
        if (doc.visibilityState === 'hidden') {
          this.flush();
        }
      });
    } catch {
      // Telemetry must never break the page.
    }
  }

  private scheduleFlush(): void {
    if (this.flushDelayMs <= 0 || this.flushTimer !== undefined) {
      return;
    }
    try {
      const timer = setTimeout(() => {
        this.flushTimer = undefined;
        this.flush();
      }, this.flushDelayMs);
      // Never keep a Node process (tests, SSR) alive for telemetry.
      (timer as { unref?: () => void }).unref?.();
      this.flushTimer = timer;
    } catch {
      // Telemetry must never break the page.
    }
  }

  private cancelScheduledFlush(): void {
    if (this.flushTimer !== undefined) {
      clearTimeout(this.flushTimer);
      this.flushTimer = undefined;
    }
  }

  private dispatch(payload: TelemetryEventPayload): void {
    try {
      this.send(payload);
    } catch {
      // Fire and forget.
    }
  }
}

let defaultBuffer: TelemetryBuffer | undefined;

/**
 * The shared buffer wired to the silent host sender. Created on first use, which
 * is also when the page-lifecycle listeners are installed (once).
 */
export function getTelemetryBuffer(): TelemetryBuffer {
  if (!defaultBuffer) {
    defaultBuffer = new TelemetryBuffer(sendTelemetryToHost, DEFAULT_FLUSH_DELAY_MS);
    defaultBuffer.attachPageLifecycle(
      typeof window === 'undefined' ? undefined : window,
      typeof document === 'undefined' ? undefined : document
    );
  }
  return defaultBuffer;
}
