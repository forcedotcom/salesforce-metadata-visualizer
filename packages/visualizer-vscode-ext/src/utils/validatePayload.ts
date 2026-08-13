/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

export const PAYLOAD_SOFT_LIMIT_BYTES = 256 * 1024;
export const PAYLOAD_HARD_LIMIT_BYTES = 1024 * 1024;
export const PAYLOAD_MAX_DEPTH = 64;
const PAYLOAD_MAX_PROPERTIES = 100_000;
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

export type PayloadInspection =
  | { valid: true; byteSize: number; exceedsSoftLimit: boolean }
  | {
      valid: false;
      reason: 'unsafe_shape' | 'too_deep' | 'too_many_properties' | 'too_large';
      byteSize: number;
    };

const utf8Size = (value: string): number => Buffer.byteLength(value, 'utf8');

/** Inspect JSON-like input without invoking getters or serializing the payload. */
export function inspectPayload(root: unknown): PayloadInspection {
  const seen = new WeakSet<object>();
  const stack: Array<{ value: unknown; depth: number }> = [{ value: root, depth: 0 }];
  let byteSize = 0;
  let propertyCount = 0;

  while (stack.length > 0) {
    const { value, depth } = stack.pop()!;
    if (depth > PAYLOAD_MAX_DEPTH) {
      return { valid: false, reason: 'too_deep', byteSize };
    }

    if (value === null || typeof value === 'boolean') {
      byteSize += value === null ? 4 : value ? 4 : 5;
    } else if (typeof value === 'string') {
      byteSize += utf8Size(JSON.stringify(value));
    } else if (typeof value === 'number') {
      if (!Number.isFinite(value)) {
        return { valid: false, reason: 'unsafe_shape', byteSize };
      }
      byteSize += String(value).length;
    } else if (typeof value !== 'object') {
      return { valid: false, reason: 'unsafe_shape', byteSize };
    } else {
      if (seen.has(value)) {
        return { valid: false, reason: 'unsafe_shape', byteSize };
      }
      seen.add(value);

      const isArray = Array.isArray(value);
      const prototype = Reflect.getPrototypeOf(value);
      if (
        (!isArray && prototype !== Object.prototype && prototype !== null) ||
        (isArray && prototype !== Array.prototype)
      ) {
        return { valid: false, reason: 'unsafe_shape', byteSize };
      }

      byteSize += 2;
      const keys = Reflect.ownKeys(value);
      for (const key of keys) {
        if (isArray && key === 'length') {
          continue;
        }
        if (typeof key !== 'string' || FORBIDDEN_KEYS.has(key)) {
          return { valid: false, reason: 'unsafe_shape', byteSize };
        }
        const descriptor = Object.getOwnPropertyDescriptor(value, key);
        if (!descriptor || !('value' in descriptor) || descriptor.get || descriptor.set) {
          return { valid: false, reason: 'unsafe_shape', byteSize };
        }
        propertyCount += 1;
        if (propertyCount > PAYLOAD_MAX_PROPERTIES) {
          return { valid: false, reason: 'too_many_properties', byteSize };
        }
        // Include a conservative separator byte per entry as well as the
        // serialized key and colon. Slight over-counting on the final entry is
        // preferable to accepting a payload just above the hard limit.
        byteSize += utf8Size(JSON.stringify(key)) + 3;
        if (byteSize > PAYLOAD_HARD_LIMIT_BYTES) {
          return { valid: false, reason: 'too_large', byteSize };
        }
        stack.push({ value: descriptor.value, depth: depth + 1 });
      }
    }

    if (byteSize > PAYLOAD_HARD_LIMIT_BYTES) {
      return { valid: false, reason: 'too_large', byteSize };
    }
  }

  return {
    valid: true,
    byteSize,
    exceedsSoftLimit: byteSize > PAYLOAD_SOFT_LIMIT_BYTES,
  };
}
