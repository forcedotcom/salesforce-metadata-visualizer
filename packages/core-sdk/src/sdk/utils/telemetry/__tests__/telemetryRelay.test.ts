/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import { TelemetryRateLimiter, relayTelemetryEvent } from '../telemetryRelay';
import { SELECTION_ELEMENT_TYPES, parseTelemetryEvent } from '../telemetryEvents';

const VALID = {
  schemaVersion: 1,
  name: 'vibeEdit.selection',
  properties: { action: 'add', elementType: 'field' },
  measurements: { count: 2 },
};

describe('relayTelemetryEvent', () => {
  let sink: { sendEvent: jest.Mock };

  beforeEach(() => {
    sink = { sendEvent: jest.fn() };
  });

  it('forwards a valid event once, merged with host properties', () => {
    const result = relayTelemetryEvent(VALID, {
      sink,
      hostProperties: { pluginId: 'schema', sessionId: 's-1' },
    });

    expect(result).toBe('forwarded');
    expect(sink.sendEvent).toHaveBeenCalledTimes(1);
    expect(sink.sendEvent).toHaveBeenCalledWith(
      'vibeEdit.selection',
      { action: 'add', elementType: 'field', pluginId: 'schema', sessionId: 's-1' },
      { count: 2 }
    );
  });

  it('lets host properties win over iframe properties', () => {
    // The strict schema rejects a spoofed pluginId outright...
    const spoofed = { ...VALID, properties: { ...VALID.properties, pluginId: 'spoof' } };
    expect(relayTelemetryEvent(spoofed, { sink, hostProperties: { pluginId: 'host' } })).toBe(
      'invalid'
    );
    expect(sink.sendEvent).not.toHaveBeenCalled();

    // ...and host values are spread last regardless, as a second line of defense.
    relayTelemetryEvent(VALID, { sink, hostProperties: { action: 'host-wins' } });
    expect(sink.sendEvent.mock.calls[0][1].action).toBe('host-wins');
  });

  it.each([
    ['null', null],
    ['an unknown name', { ...VALID, name: 'other.event' }],
    ['an extra top-level key', { ...VALID, pluginId: 'spoof' }],
    ['an out-of-range measurement', { ...VALID, measurements: { count: 10001 } }],
    ['an out-of-enum property', { ...VALID, properties: { action: 'X', elementType: 'field' } }],
  ])('rejects %s without calling the sink', (_label, payload) => {
    expect(relayTelemetryEvent(payload, { sink, hostProperties: {} })).toBe('invalid');
    expect(sink.sendEvent).not.toHaveBeenCalled();
  });

  it('swallows a sink that throws and reports invalid', () => {
    sink.sendEvent.mockImplementation(() => {
      throw new Error('sink down');
    });
    expect(() => relayTelemetryEvent(VALID, { sink, hostProperties: {} })).not.toThrow();
    expect(relayTelemetryEvent(VALID, { sink, hostProperties: {} })).toBe('invalid');
  });

  it('never forwards sentinel data, even in a property that has a fallback', () => {
    const sentinel = {
      ...VALID,
      properties: { action: 'add', elementType: 'SENTINEL_API__c' },
    };
    // An unknown element type is counted as 'other' rather than dropped, and the
    // original string never reaches the sink.
    expect(relayTelemetryEvent(sentinel, { sink, hostProperties: {} })).toBe('forwarded');
    expect(sink.sendEvent.mock.calls[0][1]).toEqual({ action: 'add', elementType: 'other' });

    const sentinelAction = { ...VALID, properties: { action: 'SENTINEL', elementType: 'field' } };
    expect(relayTelemetryEvent(sentinelAction, { sink, hostProperties: {} })).toBe('invalid');
    expect(JSON.stringify(sink.sendEvent.mock.calls)).not.toContain('SENTINEL');
  });

  describe('rate limiting', () => {
    it('drops events past the budget, without parsing or calling the sink', () => {
      const limiter = new TelemetryRateLimiter(2, 60_000, () => 0);
      const options = { sink, hostProperties: {}, limiter };

      expect(relayTelemetryEvent(VALID, options)).toBe('forwarded');
      expect(relayTelemetryEvent(VALID, options)).toBe('forwarded');
      expect(relayTelemetryEvent(VALID, options)).toBe('rate_limited');
      expect(sink.sendEvent).toHaveBeenCalledTimes(2);
    });

    it('rate-limits before parsing, so garbage floods are bounded cheaply', () => {
      const limiter = new TelemetryRateLimiter(0, 60_000, () => 0);
      const hostile = {
        get schemaVersion(): number {
          throw new Error('payload must not be read once the budget is spent');
        },
      };
      expect(relayTelemetryEvent(hostile, { sink, hostProperties: {}, limiter })).toBe(
        'rate_limited'
      );
    });

    it('counts invalid payloads against the budget', () => {
      const limiter = new TelemetryRateLimiter(1, 60_000, () => 0);
      const options = { sink, hostProperties: {}, limiter };
      expect(relayTelemetryEvent('garbage', options)).toBe('invalid');
      expect(relayTelemetryEvent(VALID, options)).toBe('rate_limited');
    });

    it('forwards everything when no limiter is supplied', () => {
      for (let i = 0; i < 300; i += 1) {
        relayTelemetryEvent(VALID, { sink, hostProperties: {} });
      }
      expect(sink.sendEvent).toHaveBeenCalledTimes(300);
    });
  });
});

describe('TelemetryRateLimiter', () => {
  it('allows maxEvents, rejects the next, and allows again once the window slides', () => {
    let now = 1_000;
    const limiter = new TelemetryRateLimiter(3, 1_000, () => now);

    expect(limiter.tryAcquire()).toBe(true);
    now += 100;
    expect(limiter.tryAcquire()).toBe(true);
    now += 100;
    expect(limiter.tryAcquire()).toBe(true);
    now += 100;
    expect(limiter.tryAcquire()).toBe(false);

    // The first event (t=1000) leaves the window at t=2000.
    now = 1_999;
    expect(limiter.tryAcquire()).toBe(false);
    now = 2_000;
    expect(limiter.tryAcquire()).toBe(true);
    expect(limiter.tryAcquire()).toBe(false);
  });

  it('does not count rejected attempts against the window', () => {
    let now = 0;
    const limiter = new TelemetryRateLimiter(1, 1_000, () => now);
    expect(limiter.tryAcquire()).toBe(true);
    for (let i = 0; i < 10; i += 1) {
      now += 50;
      expect(limiter.tryAcquire()).toBe(false);
    }
    now = 1_000;
    expect(limiter.tryAcquire()).toBe(true);
  });

  it('defaults to 300 events per minute', () => {
    const limiter = new TelemetryRateLimiter();
    let allowed = 0;
    for (let i = 0; i < 400; i += 1) {
      if (limiter.tryAcquire()) {
        allowed += 1;
      }
    }
    expect(allowed).toBe(300);
  });

  it('leaves room for one worst-case selection flush (add/remove x element types)', () => {
    // 2 actions x every element type (including 'other') is the largest flush.
    const limiter = new TelemetryRateLimiter();
    const buckets = 2 * SELECTION_ELEMENT_TYPES.length;
    for (let i = 0; i < buckets; i += 1) {
      expect(limiter.tryAcquire()).toBe(true);
    }
  });
});

describe('relay output round-trips through the validator', () => {
  it('only ever hands the sink validated, re-parsable events', () => {
    const sink = { sendEvent: jest.fn() };
    relayTelemetryEvent(VALID, { sink, hostProperties: {} });
    const [name, properties, measurements] = sink.sendEvent.mock.calls[0];
    expect(
      parseTelemetryEvent({ schemaVersion: 1, name, properties, measurements })
    ).not.toBeNull();
  });
});
