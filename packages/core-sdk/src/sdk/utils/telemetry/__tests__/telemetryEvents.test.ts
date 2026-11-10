/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import {
  MAX_TELEMETRY_COUNT,
  SELECTION_ELEMENT_TYPES,
  parseTelemetryEvent,
  toElementTypeBucket,
  type TelemetryEventPayload,
} from '../telemetryEvents';

const VALID: Record<string, TelemetryEventPayload> = {
  selectMode: {
    schemaVersion: 1,
    name: 'vibeEdit.selectMode',
    properties: { action: 'enter' },
    measurements: {},
  },
  selection: {
    schemaVersion: 1,
    name: 'vibeEdit.selection',
    properties: { action: 'add', elementType: 'field' },
    measurements: { count: 2 },
  },
  abandoned: {
    schemaVersion: 1,
    name: 'vibeEdit.promptAbandoned',
    properties: { hadText: 'true' },
    measurements: { attachmentCount: 0 },
  },
};

/** Deep clone of a valid payload with a mutation applied. */
function mutated(key: keyof typeof VALID, mutate: (payload: Record<string, any>) => void): unknown {
  const copy = JSON.parse(JSON.stringify(VALID[key])) as Record<string, any>;
  mutate(copy);
  return copy;
}

describe('parseTelemetryEvent', () => {
  describe('accepts', () => {
    it.each(Object.keys(VALID))('a valid %s event', (key) => {
      expect(parseTelemetryEvent(VALID[key])).toEqual(VALID[key]);
    });

    it('returns a fresh copy, not the input object', () => {
      const parsed = parseTelemetryEvent(VALID.selection);
      expect(parsed).not.toBe(VALID.selection);
      expect(parsed?.properties).not.toBe(VALID.selection.properties);
    });

    it('accepts null-prototype objects (structured-clone shapes)', () => {
      const payload = Object.assign(Object.create(null), {
        schemaVersion: 1,
        name: 'vibeEdit.selectMode',
        properties: Object.assign(Object.create(null), { action: 'exit' }),
        measurements: Object.create(null),
      });
      expect(parseTelemetryEvent(payload)?.properties).toEqual({ action: 'exit' });
    });

    it('accepts the boundary measurement values', () => {
      expect(
        parseTelemetryEvent(mutated('selection', (p) => (p.measurements.count = 1)))
      ).not.toBeNull();
      expect(
        parseTelemetryEvent(
          mutated('selection', (p) => (p.measurements.count = MAX_TELEMETRY_COUNT))
        )
      ).not.toBeNull();
      expect(
        parseTelemetryEvent(mutated('abandoned', (p) => (p.measurements.attachmentCount = 0)))
      ).not.toBeNull();
    });

    it.each([...SELECTION_ELEMENT_TYPES])('vibeEdit.selection elementType %s', (elementType) => {
      expect(
        parseTelemetryEvent(mutated('selection', (p) => (p.properties.elementType = elementType)))
      ).toMatchObject({ properties: { elementType } });
    });

    it('counts an elementType this host does not know as other, instead of dropping the event', () => {
      // An iframe built against a newer element type list than the host's.
      const parsed = parseTelemetryEvent(
        mutated('selection', (p) => (p.properties.elementType = 'SENTINEL_FUTURE_TYPE'))
      );
      expect(parsed).toEqual({
        ...VALID.selection,
        properties: { action: 'add', elementType: 'other' },
      });
      expect(JSON.stringify(parsed)).not.toContain('SENTINEL');
    });
  });

  describe('SELECTION_ELEMENT_TYPES', () => {
    it('has no duplicates and ends with the other fallback', () => {
      expect(new Set(SELECTION_ELEMENT_TYPES).size).toBe(SELECTION_ELEMENT_TYPES.length);
      expect(SELECTION_ELEMENT_TYPES[SELECTION_ELEMENT_TYPES.length - 1]).toBe('other');
    });

    it.each([
      // Types the first-party plugins emit that an earlier list missed.
      'subagent',
      'topic',
      'action-input',
      'action-output',
      'screen',
      'assignment',
      'decision',
      'recordCreate',
      'subflow',
      'stage',
      'flowAccesses',
      'applicationVisibilities',
    ])('names %s instead of bucketing it to other', (type) => {
      expect(toElementTypeBucket(type)).toBe(type);
    });
  });

  describe('rejects', () => {
    it('an unknown event name', () => {
      expect(parseTelemetryEvent(mutated('selection', (p) => (p.name = 'viz.other')))).toBeNull();
    });

    it('a name that is an Object.prototype key', () => {
      expect(parseTelemetryEvent(mutated('selection', (p) => (p.name = 'constructor')))).toBeNull();
      expect(parseTelemetryEvent(mutated('selection', (p) => (p.name = '__proto__')))).toBeNull();
    });

    it('a missing property key', () => {
      expect(
        parseTelemetryEvent(mutated('selection', (p) => delete p.properties.elementType))
      ).toBeNull();
    });

    it('an extra property key, including a spoofed pluginId', () => {
      expect(
        parseTelemetryEvent(mutated('selection', (p) => (p.properties.pluginId = 'spoof')))
      ).toBeNull();
      expect(
        parseTelemetryEvent(mutated('selection', (p) => (p.properties.free = 'text')))
      ).toBeNull();
    });

    it('a property value outside the closed list, where no fallback applies', () => {
      expect(
        parseTelemetryEvent(mutated('selection', (p) => (p.properties.action = 'Account')))
      ).toBeNull();
      expect(
        parseTelemetryEvent(mutated('abandoned', (p) => (p.properties.hadText = 'maybe')))
      ).toBeNull();
    });

    it('a non-string property value, including elementType', () => {
      expect(
        parseTelemetryEvent(mutated('abandoned', (p) => (p.properties.hadText = true)))
      ).toBeNull();
      expect(
        parseTelemetryEvent(mutated('selection', (p) => (p.properties.elementType = 7)))
      ).toBeNull();
    });

    it('a missing measurement key', () => {
      expect(
        parseTelemetryEvent(mutated('selection', (p) => delete p.measurements.count))
      ).toBeNull();
    });

    it('an extra measurement key', () => {
      expect(
        parseTelemetryEvent(mutated('selection', (p) => (p.measurements.extra = 1)))
      ).toBeNull();
      expect(
        parseTelemetryEvent(mutated('selectMode', (p) => (p.measurements.count = 1)))
      ).toBeNull();
    });

    it.each([
      ['a non-integer', 1.5],
      ['negative', -1],
      ['zero where the minimum is 1', 0],
      ['above the maximum', MAX_TELEMETRY_COUNT + 1],
      ['NaN', NaN],
      ['Infinity', Infinity],
      ['a numeric string', '3'],
    ])('a measurement that is %s', (_label, value) => {
      const payload = mutated('selection', () => undefined) as any;
      payload.measurements.count = value;
      expect(parseTelemetryEvent(payload)).toBeNull();
    });

    it('a negative attachmentCount', () => {
      const payload = mutated('abandoned', () => undefined) as any;
      payload.measurements.attachmentCount = -1;
      expect(parseTelemetryEvent(payload)).toBeNull();
    });

    it('a wrong or missing schemaVersion', () => {
      expect(parseTelemetryEvent(mutated('selection', (p) => (p.schemaVersion = 2)))).toBeNull();
      expect(parseTelemetryEvent(mutated('selection', (p) => (p.schemaVersion = '1')))).toBeNull();
      expect(parseTelemetryEvent(mutated('selection', (p) => delete p.schemaVersion))).toBeNull();
    });

    it('an extra top-level key', () => {
      expect(parseTelemetryEvent(mutated('selection', (p) => (p.pluginId = 'spoof')))).toBeNull();
    });

    it('a missing properties or measurements object', () => {
      expect(parseTelemetryEvent(mutated('selection', (p) => delete p.properties))).toBeNull();
      expect(parseTelemetryEvent(mutated('selection', (p) => delete p.measurements))).toBeNull();
    });

    it('properties or measurements that are not plain objects', () => {
      expect(parseTelemetryEvent(mutated('selectMode', (p) => (p.measurements = [])))).toBeNull();
      expect(parseTelemetryEvent(mutated('selection', (p) => (p.properties = 'zoom')))).toBeNull();
    });

    it.each([
      ['null', null],
      ['undefined', undefined],
      ['a string', 'vibeEdit.selection'],
      ['a number', 1],
      ['an array', [VALID.selection]],
      ['an empty object', {}],
    ])('%s', (_label, value) => {
      expect(parseTelemetryEvent(value)).toBeNull();
    });

    it('a class instance', () => {
      class Payload {
        schemaVersion = 1;
        name = 'vibeEdit.selectMode';
        properties = { action: 'enter' };
        measurements = {};
      }
      expect(parseTelemetryEvent(new Payload())).toBeNull();
    });

    it('an object with a throwing getter, without throwing', () => {
      const payload = {
        schemaVersion: 1,
        get name(): string {
          throw new Error('boom');
        },
        properties: { action: 'enter' },
        measurements: {},
      };
      expect(() => parseTelemetryEvent(payload)).not.toThrow();
      expect(parseTelemetryEvent(payload)).toBeNull();
    });

    it('an accessor property even when it returns a valid value', () => {
      const properties = {};
      Object.defineProperty(properties, 'action', { get: () => 'enter', enumerable: true });
      expect(
        parseTelemetryEvent({
          schemaVersion: 1,
          name: 'vibeEdit.selectMode',
          properties,
          measurements: {},
        })
      ).toBeNull();
    });

    it('a symbol key', () => {
      const payload = mutated('selectMode', () => undefined) as any;
      payload[Symbol('x')] = 1;
      expect(parseTelemetryEvent(payload)).toBeNull();
    });

    it('a hostile proxy, without throwing', () => {
      const proxy = new Proxy(
        {},
        {
          getPrototypeOf() {
            throw new Error('trap');
          },
        }
      );
      expect(() => parseTelemetryEvent(proxy)).not.toThrow();
      expect(parseTelemetryEvent(proxy)).toBeNull();
    });

    it('a cyclic object, without throwing', () => {
      const payload: any = { schemaVersion: 1, name: 'vibeEdit.selectMode', measurements: {} };
      payload.properties = payload;
      expect(parseTelemetryEvent(payload)).toBeNull();
    });
  });
});

describe('toElementTypeBucket', () => {
  it('passes known types through', () => {
    expect(toElementTypeBucket('field')).toBe('field');
    expect(toElementTypeBucket('start-agent')).toBe('start-agent');
  });

  it('maps unknown types to other, without leaking the type', () => {
    expect(toElementTypeBucket('MyCustomType')).toBe('other');
    expect(toElementTypeBucket('')).toBe('other');
    expect(toElementTypeBucket('constructor')).toBe('other');
    expect(toElementTypeBucket('__proto__')).toBe('other');
  });

  it('maps non-strings to other', () => {
    expect(toElementTypeBucket(undefined as unknown as string)).toBe('other');
  });
});
