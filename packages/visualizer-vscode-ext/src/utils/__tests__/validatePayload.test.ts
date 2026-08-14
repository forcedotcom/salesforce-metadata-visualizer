/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import {
  validateAndSnapshotPayload,
  PAYLOAD_HARD_LIMIT_BYTES,
  PAYLOAD_MAX_DEPTH,
  PAYLOAD_SOFT_LIMIT_BYTES,
} from '../validatePayload';

describe('validateAndSnapshotPayload', () => {
  it('accepts ordinary JSON-like payloads and reports the soft-limit band', () => {
    expect(validateAndSnapshotPayload({ nodes: [{ id: 'start' }], enabled: true }).valid).toBe(
      true
    );

    const large = validateAndSnapshotPayload({ text: 'x'.repeat(PAYLOAD_SOFT_LIMIT_BYTES) });
    expect(large).toMatchObject({ valid: true, exceedsSoftLimit: true });
  });

  it('creates a detached snapshot and reports the exact UTF-8 JSON size', () => {
    const input = { label: '🚀', nested: [1, { enabled: true }] };
    const result = validateAndSnapshotPayload(input);
    expect(result.valid).toBe(true);
    if (!result.valid) {
      return;
    }
    expect(result.snapshot).toEqual(input);
    expect(result.snapshot).not.toBe(input);
    expect((result.snapshot as typeof input).nested).not.toBe(input.nested);
    expect(result.byteSize).toBe(Buffer.byteLength(JSON.stringify(input), 'utf8'));

    input.nested[1] = { enabled: false };
    expect((result.snapshot as typeof input).nested[1]).toEqual({ enabled: true });
  });

  it('reports exact UTF-8 JSON size for array-heavy payloads', () => {
    const input = Array.from({ length: 512 }, (_, index) => [index, `node-${index}-🚀`, true]);
    const result = validateAndSnapshotPayload(input);

    expect(result.valid).toBe(true);
    if (result.valid) {
      expect(result.byteSize).toBe(Buffer.byteLength(JSON.stringify(input), 'utf8'));
    }
  });

  it('rejects nested forbidden keys', () => {
    const payload = JSON.parse('{"safe":{"prototype":{"pollute":true}}}');
    expect(validateAndSnapshotPayload(payload)).toMatchObject({
      valid: false,
      reason: 'unsafe_shape',
    });
  });

  it('rejects accessors without evaluating them', () => {
    const getter = jest.fn(() => 'secret');
    const payload = {};
    Object.defineProperty(payload, 'value', { enumerable: true, get: getter });

    expect(validateAndSnapshotPayload(payload)).toMatchObject({
      valid: false,
      reason: 'unsafe_shape',
    });
    expect(getter).not.toHaveBeenCalled();
  });

  it('rejects unusual prototypes, symbol keys, and repeated object references', () => {
    expect(validateAndSnapshotPayload(Object.create({ inherited: true }))).toMatchObject({
      valid: false,
      reason: 'unsafe_shape',
    });

    const symbolPayload = { [Symbol('hidden')]: true };
    expect(validateAndSnapshotPayload(symbolPayload)).toMatchObject({
      valid: false,
      reason: 'unsafe_shape',
    });

    const cyclic: { self?: unknown } = {};
    cyclic.self = cyclic;
    expect(validateAndSnapshotPayload(cyclic)).toMatchObject({
      valid: false,
      reason: 'unsafe_shape',
    });
  });

  it('rejects sparse arrays and catches thrown reflection traps', () => {
    const sparse = new Array(2);
    sparse[1] = 'value';
    expect(validateAndSnapshotPayload(sparse)).toMatchObject({
      valid: false,
      reason: 'unsafe_shape',
    });
    const trapped = new Proxy(
      {},
      {
        getPrototypeOf: () => {
          throw new Error('trap');
        },
      }
    );
    expect(validateAndSnapshotPayload(trapped)).toMatchObject({
      valid: false,
      reason: 'unsafe_shape',
    });
  });

  it('enforces depth and hard-size limits', () => {
    let nested: Record<string, unknown> = {};
    const root = nested;
    for (let i = 0; i <= PAYLOAD_MAX_DEPTH; i += 1) {
      const next: Record<string, unknown> = {};
      nested.next = next;
      nested = next;
    }
    expect(validateAndSnapshotPayload(root)).toMatchObject({ valid: false, reason: 'too_deep' });

    expect(
      validateAndSnapshotPayload({ text: 'x'.repeat(PAYLOAD_HARD_LIMIT_BYTES) })
    ).toMatchObject({ valid: false, reason: 'too_large' });
  });
});
