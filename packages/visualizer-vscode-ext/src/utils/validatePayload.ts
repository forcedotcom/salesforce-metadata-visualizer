/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

export const PAYLOAD_SOFT_LIMIT_BYTES = 256 * 1024;
export const PAYLOAD_HARD_LIMIT_BYTES = 1024 * 1024;
export const PAYLOAD_MAX_DEPTH = 64;
export const PAYLOAD_MAX_PROPERTIES = 100_000;
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

export type PayloadInspectionFailureReason =
  | 'unsafe_shape'
  | 'too_deep'
  | 'too_many_properties'
  | 'too_large';

export type PayloadSnapshotResult =
  | {
      valid: true;
      snapshot: unknown;
      byteSize: number;
      exceedsSoftLimit: boolean;
    }
  | {
      valid: false;
      reason: PayloadInspectionFailureReason;
      byteSize: number;
    };

interface VisitSuccess {
  ok: true;
  snapshot: unknown;
  byteSize: number;
}

interface VisitFailure {
  ok: false;
  reason: PayloadInspectionFailureReason;
  byteSize: number;
}

type VisitResult = VisitSuccess | VisitFailure;

const utf8Size = (value: string): number => Buffer.byteLength(value, 'utf8');

/**
 * Validate JSON-like input and build a detached snapshot in the same traversal.
 * Property values are read once from data descriptors; getters are never run.
 * Thrown Proxy/reflection failures are normalized to `unsafe_shape`.
 */
export function validateAndSnapshotPayload(root: unknown): PayloadSnapshotResult {
  const seen = new WeakSet<object>();
  let propertyCount = 0;
  let observedBytes = 0;

  const fail = (
    reason: PayloadInspectionFailureReason,
    byteSize = observedBytes
  ): VisitFailure => ({
    ok: false,
    reason,
    byteSize,
  });

  const addBytes = (current: number, addition: number): VisitFailure | number => {
    const next = current + addition;
    observedBytes = Math.max(observedBytes, next);
    return next > PAYLOAD_HARD_LIMIT_BYTES ? fail('too_large', next) : next;
  };

  const visit = (value: unknown, depth: number): VisitResult => {
    if (depth > PAYLOAD_MAX_DEPTH) {
      return fail('too_deep');
    }

    if (
      value === null ||
      typeof value === 'boolean' ||
      typeof value === 'string' ||
      typeof value === 'number'
    ) {
      if (typeof value === 'number' && !Number.isFinite(value)) {
        return fail('unsafe_shape');
      }
      const serialized = JSON.stringify(value);
      if (serialized === undefined) {
        return fail('unsafe_shape');
      }
      const byteSize = utf8Size(serialized);
      observedBytes = Math.max(observedBytes, byteSize);
      return byteSize > PAYLOAD_HARD_LIMIT_BYTES
        ? fail('too_large', byteSize)
        : { ok: true, snapshot: value, byteSize };
    }

    if (typeof value !== 'object') {
      return fail('unsafe_shape');
    }
    if (seen.has(value)) {
      return fail('unsafe_shape');
    }
    seen.add(value);

    let isArray: boolean;
    let prototype: object | null;
    try {
      isArray = Array.isArray(value);
      prototype = Reflect.getPrototypeOf(value);
    } catch {
      return fail('unsafe_shape');
    }
    if (
      (!isArray && prototype !== Object.prototype && prototype !== null) ||
      (isArray && prototype !== Array.prototype)
    ) {
      return fail('unsafe_shape');
    }

    if (isArray) {
      let lengthDescriptor: PropertyDescriptor | undefined;
      try {
        lengthDescriptor = Object.getOwnPropertyDescriptor(value, 'length');
      } catch {
        return fail('unsafe_shape');
      }
      const lengthValue: unknown = lengthDescriptor
        ? (lengthDescriptor.value as unknown)
        : undefined;
      if (
        typeof lengthValue !== 'number' ||
        !Number.isSafeInteger(lengthValue) ||
        lengthValue < 0
      ) {
        return fail('unsafe_shape');
      }
      const length = lengthValue;
      if (length > PAYLOAD_MAX_PROPERTIES - propertyCount) {
        return fail('too_many_properties');
      }

      let keys: ArrayLike<string | symbol>;
      try {
        keys = Reflect.ownKeys(value);
      } catch {
        return fail('unsafe_shape');
      }
      if (keys.length !== length + 1) {
        return fail('unsafe_shape');
      }

      propertyCount += length;
      const snapshot: unknown[] = new Array(length);
      let byteSize: number | VisitFailure = 2 + Math.max(0, length - 1);
      if (byteSize > PAYLOAD_HARD_LIMIT_BYTES) {
        return fail('too_large', byteSize);
      }

      for (let index = 0; index < length; index += 1) {
        const key = String(index);
        let descriptor: PropertyDescriptor | undefined;
        try {
          descriptor = Object.getOwnPropertyDescriptor(value, key);
        } catch {
          return fail('unsafe_shape');
        }
        if (!descriptor || !('value' in descriptor) || descriptor.get || descriptor.set) {
          return fail('unsafe_shape');
        }
        const child = visit(descriptor.value, depth + 1);
        if (!child.ok) {
          return child;
        }
        snapshot[index] = child.snapshot;
        byteSize = addBytes(byteSize, child.byteSize);
        if (typeof byteSize !== 'number') {
          return byteSize;
        }
      }
      return { ok: true, snapshot, byteSize };
    }

    let keys: ArrayLike<string | symbol>;
    try {
      keys = Reflect.ownKeys(value);
    } catch {
      return fail('unsafe_shape');
    }
    if (keys.length > PAYLOAD_MAX_PROPERTIES - propertyCount) {
      return fail('too_many_properties');
    }
    propertyCount += keys.length;

    const snapshot: Record<string, unknown> = {};
    let byteSize: number | VisitFailure = 2 + Math.max(0, keys.length - 1);
    for (const key of Array.from(keys)) {
      if (typeof key !== 'string' || FORBIDDEN_KEYS.has(key)) {
        return fail('unsafe_shape');
      }
      let descriptor: PropertyDescriptor | undefined;
      try {
        descriptor = Object.getOwnPropertyDescriptor(value, key);
      } catch {
        return fail('unsafe_shape');
      }
      if (
        !descriptor ||
        !descriptor.enumerable ||
        !('value' in descriptor) ||
        descriptor.get ||
        descriptor.set
      ) {
        return fail('unsafe_shape');
      }
      const child = visit(descriptor.value, depth + 1);
      if (!child.ok) {
        return child;
      }
      snapshot[key] = child.snapshot;
      byteSize = addBytes(byteSize, utf8Size(JSON.stringify(key)) + 1 + child.byteSize);
      if (typeof byteSize !== 'number') {
        return byteSize;
      }
    }
    return { ok: true, snapshot, byteSize };
  };

  let result: VisitResult;
  try {
    result = visit(root, 0);
  } catch {
    return { valid: false, reason: 'unsafe_shape', byteSize: observedBytes };
  }
  if (!result.ok) {
    return { valid: false, reason: result.reason, byteSize: result.byteSize };
  }
  return {
    valid: true,
    snapshot: result.snapshot,
    byteSize: result.byteSize,
    exceedsSoftLimit: result.byteSize > PAYLOAD_SOFT_LIMIT_BYTES,
  };
}
