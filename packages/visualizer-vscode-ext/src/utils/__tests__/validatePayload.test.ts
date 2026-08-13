/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import {
  inspectPayload,
  PAYLOAD_HARD_LIMIT_BYTES,
  PAYLOAD_MAX_DEPTH,
  PAYLOAD_SOFT_LIMIT_BYTES,
} from '../validatePayload';

describe('inspectPayload', () => {
  it('accepts ordinary JSON-like payloads and reports the soft-limit band', () => {
    expect(inspectPayload({ nodes: [{ id: 'start' }], enabled: true }).valid).toBe(true);

    const large = inspectPayload({ text: 'x'.repeat(PAYLOAD_SOFT_LIMIT_BYTES) });
    expect(large).toMatchObject({ valid: true, exceedsSoftLimit: true });
  });

  it('rejects nested forbidden keys', () => {
    const payload = JSON.parse('{"safe":{"prototype":{"pollute":true}}}');
    expect(inspectPayload(payload)).toMatchObject({ valid: false, reason: 'unsafe_shape' });
  });

  it('rejects accessors without evaluating them', () => {
    const getter = jest.fn(() => 'secret');
    const payload = {};
    Object.defineProperty(payload, 'value', { enumerable: true, get: getter });

    expect(inspectPayload(payload)).toMatchObject({ valid: false, reason: 'unsafe_shape' });
    expect(getter).not.toHaveBeenCalled();
  });

  it('rejects unusual prototypes, symbol keys, and repeated object references', () => {
    expect(inspectPayload(Object.create({ inherited: true }))).toMatchObject({
      valid: false,
      reason: 'unsafe_shape',
    });

    const symbolPayload = { [Symbol('hidden')]: true };
    expect(inspectPayload(symbolPayload)).toMatchObject({ valid: false, reason: 'unsafe_shape' });

    const cyclic: { self?: unknown } = {};
    cyclic.self = cyclic;
    expect(inspectPayload(cyclic)).toMatchObject({ valid: false, reason: 'unsafe_shape' });
  });

  it('enforces depth and hard-size limits', () => {
    let nested: Record<string, unknown> = {};
    const root = nested;
    for (let i = 0; i <= PAYLOAD_MAX_DEPTH; i += 1) {
      const next: Record<string, unknown> = {};
      nested.next = next;
      nested = next;
    }
    expect(inspectPayload(root)).toMatchObject({ valid: false, reason: 'too_deep' });

    expect(inspectPayload({ text: 'x'.repeat(PAYLOAD_HARD_LIMIT_BYTES) })).toMatchObject({
      valid: false,
      reason: 'too_large',
    });
  });
});
