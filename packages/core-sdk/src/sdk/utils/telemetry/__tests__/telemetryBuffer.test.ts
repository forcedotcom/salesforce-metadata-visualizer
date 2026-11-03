/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import {
  MAX_TELEMETRY_COUNT,
  parseTelemetryEvent,
  type TelemetryEventPayload,
} from '../telemetryEvents';
import { TelemetryBuffer } from '../telemetryBuffer';

const ADD_FIELD = { action: 'add', elementType: 'field' };
const REMOVE_FIELD = { action: 'remove', elementType: 'field' };

describe('TelemetryBuffer', () => {
  let sent: TelemetryEventPayload[];
  let buffer: TelemetryBuffer;

  beforeEach(() => {
    sent = [];
    buffer = new TelemetryBuffer((payload) => sent.push(payload));
  });

  it('aggregates adds into one bucket per (name, properties)', () => {
    buffer.add('vibeEdit.selection', ADD_FIELD);
    buffer.add('vibeEdit.selection', ADD_FIELD);
    buffer.add('vibeEdit.selection', ADD_FIELD, 2);
    buffer.add('vibeEdit.selection', REMOVE_FIELD);
    buffer.flush();

    expect(sent).toHaveLength(2);
    expect(sent).toContainEqual({
      schemaVersion: 1,
      name: 'vibeEdit.selection',
      properties: ADD_FIELD,
      measurements: { count: 4 },
    });
    expect(sent).toContainEqual({
      schemaVersion: 1,
      name: 'vibeEdit.selection',
      properties: REMOVE_FIELD,
      measurements: { count: 1 },
    });
  });

  it('treats property key order as irrelevant', () => {
    buffer.add('vibeEdit.selection', { action: 'add', elementType: 'field' });
    buffer.add('vibeEdit.selection', { elementType: 'field', action: 'add' });
    buffer.flush();
    expect(sent).toHaveLength(1);
    expect(sent[0].measurements).toEqual({ count: 2 });
  });

  it('flush resets, so a second flush sends nothing', () => {
    buffer.add('vibeEdit.selection', ADD_FIELD);
    buffer.flush();
    buffer.flush();
    expect(sent).toHaveLength(1);
  });

  it('flush(name) only flushes that event and leaves the rest buffered', () => {
    buffer.add('vibeEdit.selectMode', { action: 'enter' });
    buffer.add('vibeEdit.selection', ADD_FIELD);

    buffer.flush('vibeEdit.selection');
    expect(sent.map((p) => p.name)).toEqual(['vibeEdit.selection']);

    buffer.flush();
    expect(sent.map((p) => p.name)).toEqual(['vibeEdit.selection', 'vibeEdit.selectMode']);
  });

  it('caps counts at the maximum the host validator accepts', () => {
    buffer.add('vibeEdit.selection', ADD_FIELD, MAX_TELEMETRY_COUNT - 1);
    buffer.add('vibeEdit.selection', ADD_FIELD, 5);
    buffer.add('vibeEdit.selection', REMOVE_FIELD, MAX_TELEMETRY_COUNT * 3);
    buffer.flush();

    expect(sent.map((p) => p.measurements.count)).toEqual([
      MAX_TELEMETRY_COUNT,
      MAX_TELEMETRY_COUNT,
    ]);
    sent.forEach((payload) => expect(parseTelemetryEvent(payload)).not.toBeNull());
  });

  it.each([0, -1, NaN, Infinity, 0.4])('ignores an increment of %p', (n) => {
    buffer.add('vibeEdit.selection', ADD_FIELD, n);
    buffer.flush();
    expect(sent).toHaveLength(0);
  });

  it('emitNow sends immediately, without aggregation', () => {
    buffer.emitNow('vibeEdit.selectMode', { action: 'enter' });
    buffer.emitNow('vibeEdit.selectMode', { action: 'enter' });
    expect(sent).toHaveLength(2);
    expect(sent[0]).toEqual({
      schemaVersion: 1,
      name: 'vibeEdit.selectMode',
      properties: { action: 'enter' },
      measurements: {},
    });
  });

  it('emitNow carries measurements', () => {
    buffer.emitNow('vibeEdit.promptAbandoned', { hadText: 'true' }, { attachmentCount: 3 });
    expect(sent[0].measurements).toEqual({ attachmentCount: 3 });
  });

  it('copies inputs so later mutation cannot change a buffered or sent event', () => {
    const properties = { ...ADD_FIELD };
    buffer.add('vibeEdit.selection', properties);
    properties.action = 'mutated';
    buffer.flush();
    expect(sent[0].properties).toEqual(ADD_FIELD);
  });

  it('never throws when the sender throws, and still flushes the remaining buckets', () => {
    const calls: string[] = [];
    const flaky = new TelemetryBuffer((payload) => {
      calls.push(payload.properties.action);
      throw new Error('send failed');
    });
    flaky.add('vibeEdit.selection', ADD_FIELD);
    flaky.add('vibeEdit.selection', REMOVE_FIELD);

    expect(() => flaky.flush()).not.toThrow();
    expect(() => flaky.emitNow('vibeEdit.selectMode', { action: 'enter' })).not.toThrow();
    expect(calls).toEqual(['add', 'remove', 'enter']);
  });

  describe('timed flush', () => {
    beforeEach(() => jest.useFakeTimers());

    afterEach(() => jest.useRealTimers());

    it('does not schedule anything by default', () => {
      buffer.add('vibeEdit.selection', ADD_FIELD);
      jest.advanceTimersByTime(10 * 60_000);
      expect(sent).toHaveLength(0);
    });

    it('flushes pending counts once the delay after the first add elapses', () => {
      const timed = new TelemetryBuffer((payload) => sent.push(payload), 1_000);
      timed.add('vibeEdit.selection', ADD_FIELD);
      jest.advanceTimersByTime(600);
      timed.add('vibeEdit.selection', ADD_FIELD);
      jest.advanceTimersByTime(399);
      expect(sent).toHaveLength(0);

      jest.advanceTimersByTime(1);
      expect(sent).toHaveLength(1);
      expect(sent[0].measurements).toEqual({ count: 2 });
    });

    it('starts a new window after the timer fires', () => {
      const timed = new TelemetryBuffer((payload) => sent.push(payload), 1_000);
      timed.add('vibeEdit.selection', ADD_FIELD);
      jest.advanceTimersByTime(1_000);
      timed.add('vibeEdit.selection', ADD_FIELD);
      jest.advanceTimersByTime(1_000);
      expect(sent.map((p) => p.measurements.count)).toEqual([1, 1]);
    });

    it('a full flush cancels the timer, so nothing is sent twice', () => {
      const timed = new TelemetryBuffer((payload) => sent.push(payload), 1_000);
      timed.add('vibeEdit.selection', ADD_FIELD);
      timed.flush();
      jest.advanceTimersByTime(5_000);
      expect(sent).toHaveLength(1);
      expect(jest.getTimerCount()).toBe(0);
    });

    it('flush(name) leaves the timer running for the remaining buckets', () => {
      const timed = new TelemetryBuffer((payload) => sent.push(payload), 1_000);
      timed.add('vibeEdit.selectMode', { action: 'enter' });
      timed.add('vibeEdit.selection', ADD_FIELD);
      timed.flush('vibeEdit.selection');
      expect(sent.map((p) => p.name)).toEqual(['vibeEdit.selection']);

      jest.advanceTimersByTime(1_000);
      expect(sent.map((p) => p.name)).toEqual(['vibeEdit.selection', 'vibeEdit.selectMode']);
    });

    it('ignores adds that count nothing, so they never schedule a flush', () => {
      const timed = new TelemetryBuffer((payload) => sent.push(payload), 1_000);
      timed.add('vibeEdit.selection', ADD_FIELD, 0);
      expect(jest.getTimerCount()).toBe(0);
    });

    it('never throws when timers are unavailable', () => {
      const original = global.setTimeout;
      (global as { setTimeout: unknown }).setTimeout = () => {
        throw new Error('no timers');
      };
      try {
        const timed = new TelemetryBuffer((payload) => sent.push(payload), 1_000);
        expect(() => timed.add('vibeEdit.selection', ADD_FIELD)).not.toThrow();
        timed.flush();
        expect(sent).toHaveLength(1);
      } finally {
        global.setTimeout = original;
      }
    });
  });

  describe('page lifecycle', () => {
    function fakeLifecycle(visibilityState = 'visible') {
      const windowListeners: Record<string, Array<() => void>> = {};
      const documentListeners: Record<string, Array<() => void>> = {};
      const register = (store: Record<string, Array<() => void>>) =>
        jest.fn((type: string, listener: () => void) => {
          (store[type] ??= []).push(listener);
        });
      const win = { addEventListener: register(windowListeners) };
      const doc = { addEventListener: register(documentListeners), visibilityState };
      return { win, doc, windowListeners, documentListeners };
    }

    it('flushes on pagehide', () => {
      const { win, doc, windowListeners } = fakeLifecycle();
      buffer.attachPageLifecycle(win, doc);
      buffer.add('vibeEdit.selection', ADD_FIELD);

      windowListeners.pagehide.forEach((listener) => listener());
      expect(sent).toHaveLength(1);
    });

    it('flushes on visibilitychange to hidden, but not to visible', () => {
      const { win, doc, documentListeners } = fakeLifecycle('visible');
      buffer.attachPageLifecycle(win, doc);
      buffer.add('vibeEdit.selection', ADD_FIELD);

      documentListeners.visibilitychange.forEach((listener) => listener());
      expect(sent).toHaveLength(0);

      doc.visibilityState = 'hidden';
      documentListeners.visibilitychange.forEach((listener) => listener());
      expect(sent).toHaveLength(1);
    });

    it('installs listeners once, however many times it is attached', () => {
      const { win, doc } = fakeLifecycle();
      buffer.attachPageLifecycle(win, doc);
      buffer.attachPageLifecycle(win, doc);
      expect(win.addEventListener).toHaveBeenCalledTimes(1);
      expect(doc.addEventListener).toHaveBeenCalledTimes(1);
    });

    it('is a no-op without a window or document', () => {
      expect(() => buffer.attachPageLifecycle(undefined, undefined)).not.toThrow();
    });

    it('swallows listener-registration failures', () => {
      const win = {
        addEventListener: () => {
          throw new Error('nope');
        },
      };
      expect(() => buffer.attachPageLifecycle(win, undefined)).not.toThrow();
    });
  });
});

describe('default buffer', () => {
  const globals = globalThis as unknown as { window?: unknown; document?: unknown };

  afterEach(() => {
    delete globals.window;
    delete globals.document;
    jest.resetModules();
  });

  function loadWithFakeWindow() {
    const outbound = jest.fn();
    const windowListeners: Record<string, Array<() => void>> = {};
    const documentListeners: Record<string, Array<() => void>> = {};
    const addTo =
      (store: Record<string, Array<() => void>>) => (type: string, listener: () => void) => {
        (store[type] ??= []).push(listener);
      };
    const fakeWindow: Record<string, unknown> = {
      __ExtensionHostPostMessage: outbound,
      addEventListener: jest.fn(addTo(windowListeners)),
    };
    fakeWindow.parent = fakeWindow;
    globals.window = fakeWindow;
    globals.document = {
      addEventListener: jest.fn(addTo(documentListeners)),
      visibilityState: 'visible',
    };

    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const buffer = require('../telemetryBuffer') as typeof import('../telemetryBuffer');
    return { buffer, outbound, windowListeners, documentListeners, fakeWindow };
  }

  it('aggregates adds and posts one TELEMETRY_EVENT per bucket at pagehide', () => {
    const { buffer, outbound, windowListeners } = loadWithFakeWindow();

    buffer.getTelemetryBuffer().add('vibeEdit.selection', ADD_FIELD);
    buffer.getTelemetryBuffer().add('vibeEdit.selection', ADD_FIELD);
    buffer.getTelemetryBuffer().add('vibeEdit.selection', REMOVE_FIELD);
    expect(outbound).not.toHaveBeenCalled();

    windowListeners.pagehide.forEach((listener) => listener());

    expect(outbound).toHaveBeenCalledTimes(2);
    expect(outbound).toHaveBeenCalledWith({
      type: 'TELEMETRY_EVENT',
      payload: {
        schemaVersion: 1,
        name: 'vibeEdit.selection',
        properties: ADD_FIELD,
        measurements: { count: 2 },
      },
    });
  });

  it('flushes on its own a while after the first count, without any page event', () => {
    jest.useFakeTimers();
    try {
      const { buffer, outbound } = loadWithFakeWindow();
      buffer.getTelemetryBuffer().add('vibeEdit.selection', ADD_FIELD);
      jest.advanceTimersByTime(19_999);
      expect(outbound).not.toHaveBeenCalled();
      jest.advanceTimersByTime(1);
      expect(outbound).toHaveBeenCalledTimes(1);
    } finally {
      jest.useRealTimers();
    }
  });

  it('installs the lifecycle listeners once across many calls', () => {
    const { buffer, fakeWindow } = loadWithFakeWindow();
    buffer.getTelemetryBuffer().add('vibeEdit.selection', ADD_FIELD);
    buffer.getTelemetryBuffer().add('vibeEdit.selection', REMOVE_FIELD);
    buffer.getTelemetryBuffer();
    expect(fakeWindow.addEventListener).toHaveBeenCalledTimes(1);
    expect(
      (globals.document as { addEventListener: jest.Mock }).addEventListener
    ).toHaveBeenCalledTimes(1);
  });

  it('is safe with no window at all (SSR / Node)', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const buffer = require('../telemetryBuffer') as typeof import('../telemetryBuffer');
    expect(() => buffer.getTelemetryBuffer().add('vibeEdit.selection', ADD_FIELD)).not.toThrow();
    expect(() => buffer.getTelemetryBuffer().flush()).not.toThrow();
  });
});
