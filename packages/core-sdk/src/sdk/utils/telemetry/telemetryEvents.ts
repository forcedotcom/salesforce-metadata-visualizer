/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

/**
 * Schema and strict validator for the iframe -> host TELEMETRY_EVENT message.
 *
 * The payload mirrors `ITelemetry.sendEvent(name, properties, measurements)` so a
 * host can forward a validated event without reshaping it. Every property value
 * comes from a closed list and every measurement is a bounded integer, so a
 * payload can never carry free-form text (prompt text, api names, paths, ids).
 *
 * Node-safe on purpose: no React, no CSS, no `window`. This module is exported
 * from the React-free main barrel and is imported by hosts.
 */

export const TELEMETRY_SCHEMA_VERSION = 1;

export const TELEMETRY_EVENT_NAMES = [
  'vibeEdit.selectMode',
  'vibeEdit.selection',
  'vibeEdit.promptAbandoned',
] as const;
export type TelemetryEventName = (typeof TELEMETRY_EVENT_NAMES)[number];

export const SELECT_MODE_ACTIONS = ['enter', 'exit'] as const;
export type SelectModeAction = (typeof SELECT_MODE_ACTIONS)[number];

export const SELECTION_ACTIONS = ['add', 'remove'] as const;
export type SelectionAction = (typeof SELECTION_ACTIONS)[number];

/**
 * `SelectableNode.type` values emitted by the first-party plugins, plus the
 * `'other'` fallback. Anything outside this list is bucketed to `'other'` by
 * `toElementTypeBucket` (iframe side) and by `parseTelemetryEvent` (host side),
 * so a third-party plugin's custom type, or a type added after this host shipped,
 * is counted but never named.
 *
 * Keep in step with the plugins repo: Flow emits its `FlowNodeKind`, Permission
 * set emits its named-access section keys, Agent emits the types below. Every
 * entry adds up to two buckets per flush (add and remove), so the default of
 * `TelemetryRateLimiter` must stay above `2 * SELECTION_ELEMENT_TYPES.length`.
 */
export const SELECTION_ELEMENT_TYPES = [
  // Agent
  'agent',
  'start-agent',
  'subagent',
  'topic',
  'system-instructions',
  'reasoning',
  'reasoning-action',
  'action',
  'action-target',
  'action-input',
  'action-output',
  'messages',
  'description',
  'heading',
  // Flow (rows and stage steps, then FlowNodeKind minus the non-selectable end/group)
  'step',
  'detail',
  'start',
  'screen',
  'apexAction',
  'apexPluginCall',
  'emailAction',
  'externalCallout',
  'routeWork',
  'addScreenPop',
  'addSkillRequirement',
  'checkAvailability',
  'setScreenProperty',
  'assignment',
  'addPromptInstructions',
  'decision',
  'loop',
  'recordCreate',
  'recordLookup',
  'recordUpdate',
  'recordDelete',
  'recordRollback',
  'subflow',
  'wait',
  'collectionProcessor',
  'collectionSort',
  'transform',
  'customError',
  'stage',
  'interactiveStep',
  'managedContentStep',
  // Permission set
  'permissionset',
  'objectPermission',
  'fieldPermission',
  'recordTypeVisibility',
  'tabSetting',
  'apexClassAccesses',
  'pageAccesses',
  'flowAccesses',
  'agentAccesses',
  'customPermissions',
  'customMetadataTypeAccesses',
  'customSettingAccesses',
  'externalDataSourceAccesses',
  'externalCredentialPrincipalAccesses',
  'servicePresenceStatusAccesses',
  'emailRoutingAddressAccesses',
  'genComputingSummaryDefAccesses',
  'userPermissions',
  'applicationVisibilities',
  // Schema
  'object',
  'field',
  // Flexipage
  'region',
  'block',
  'dataProvider',
  // Fallback
  'other',
] as const;
export type SelectionElementType = (typeof SELECTION_ELEMENT_TYPES)[number];

export const BOOLEAN_STRINGS = ['true', 'false'] as const;

/** Upper bound for every count measurement. */
export const MAX_TELEMETRY_COUNT = 10000;

export interface TelemetryEventPayload {
  schemaVersion: typeof TELEMETRY_SCHEMA_VERSION;
  name: TelemetryEventName;
  properties: Record<string, string>;
  measurements: Record<string, number>;
}

interface EventSchema {
  /** Exact property keys, each with its closed list of allowed values. */
  properties: Record<string, readonly string[]>;
  /** Exact measurement keys, each with an inclusive integer range. */
  measurements: Record<string, { min: number; max: number }>;
  /**
   * Value substituted when a property is a string outside its closed list. A
   * property without an entry is rejected instead. Only for properties whose
   * list is expected to grow, so an iframe newer than the host still counts.
   */
  fallbacks?: Record<string, string>;
}

/** One table drives both the emitters' type buckets and the host validator. */
const SCHEMA: Record<TelemetryEventName, EventSchema> = {
  'vibeEdit.selectMode': {
    properties: { action: SELECT_MODE_ACTIONS },
    measurements: {},
  },
  'vibeEdit.selection': {
    properties: { action: SELECTION_ACTIONS, elementType: SELECTION_ELEMENT_TYPES },
    measurements: { count: { min: 1, max: MAX_TELEMETRY_COUNT } },
    fallbacks: { elementType: 'other' },
  },
  'vibeEdit.promptAbandoned': {
    properties: { hadText: BOOLEAN_STRINGS },
    measurements: { attachmentCount: { min: 0, max: MAX_TELEMETRY_COUNT } },
  },
};

const EVENT_NAME_SET: ReadonlySet<string> = new Set(TELEMETRY_EVENT_NAMES);
const ELEMENT_TYPE_SET: ReadonlySet<string> = new Set(SELECTION_ELEMENT_TYPES);

const TOP_LEVEL_KEYS = ['schemaVersion', 'name', 'properties', 'measurements'];

function isPlainObject(value: unknown): value is object {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    return false;
  }
  const prototype = Reflect.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

/**
 * Snapshot of an object's own data properties, or null unless its keys are
 * exactly `allowed`. Accessor properties and symbol keys are rejected, so the
 * validated values cannot change between the check and the use.
 */
function snapshotExactKeys(
  value: object,
  allowed: readonly string[]
): Record<string, unknown> | null {
  const keys = Reflect.ownKeys(value);
  if (keys.length !== allowed.length) {
    return null;
  }
  const snapshot: Record<string, unknown> = {};
  for (const key of keys) {
    if (typeof key !== 'string' || !allowed.includes(key)) {
      return null;
    }
    const descriptor = Reflect.getOwnPropertyDescriptor(value, key);
    if (!descriptor || !('value' in descriptor)) {
      return null;
    }
    snapshot[key] = descriptor.value;
  }
  return snapshot;
}

/**
 * Strict host-side check of an iframe TELEMETRY_EVENT payload. Returns a fresh,
 * validated copy, or null. Nothing is coerced except a string `elementType`
 * outside the closed list, which becomes `'other'` (the schema's `fallbacks`), so
 * the copy still only holds closed-list values. Any other deviation from the
 * schema (unknown name, extra or missing key, out-of-list value, non-string
 * value, non-integer or out-of-range measurement) is rejected. Never throws, even
 * on hostile input (proxies, throwing getters).
 */
export function parseTelemetryEvent(value: unknown): TelemetryEventPayload | null {
  try {
    if (!isPlainObject(value)) {
      return null;
    }
    const top = snapshotExactKeys(value, TOP_LEVEL_KEYS);
    if (!top || top.schemaVersion !== TELEMETRY_SCHEMA_VERSION) {
      return null;
    }
    const name = top.name;
    if (typeof name !== 'string' || !EVENT_NAME_SET.has(name)) {
      return null;
    }
    const schema = SCHEMA[name as TelemetryEventName];

    if (!isPlainObject(top.properties) || !isPlainObject(top.measurements)) {
      return null;
    }
    const properties = snapshotExactKeys(top.properties, Object.keys(schema.properties));
    const measurements = snapshotExactKeys(top.measurements, Object.keys(schema.measurements));
    if (!properties || !measurements) {
      return null;
    }

    const cleanProperties: Record<string, string> = {};
    for (const [key, allowedValues] of Object.entries(schema.properties)) {
      const propertyValue = properties[key];
      if (typeof propertyValue !== 'string') {
        return null;
      }
      if (allowedValues.includes(propertyValue)) {
        cleanProperties[key] = propertyValue;
        continue;
      }
      const fallback = schema.fallbacks?.[key];
      if (fallback === undefined) {
        return null;
      }
      cleanProperties[key] = fallback;
    }

    const cleanMeasurements: Record<string, number> = {};
    for (const [key, range] of Object.entries(schema.measurements)) {
      const measurementValue = measurements[key];
      if (
        typeof measurementValue !== 'number' ||
        !Number.isInteger(measurementValue) ||
        measurementValue < range.min ||
        measurementValue > range.max
      ) {
        return null;
      }
      cleanMeasurements[key] = measurementValue;
    }

    return {
      schemaVersion: TELEMETRY_SCHEMA_VERSION,
      name: name as TelemetryEventName,
      properties: cleanProperties,
      measurements: cleanMeasurements,
    };
  } catch {
    return null;
  }
}

/** Emitter side: map any element type to a closed bucket (unknown -> 'other'). */
export function toElementTypeBucket(type: string): SelectionElementType {
  return typeof type === 'string' && ELEMENT_TYPE_SET.has(type)
    ? (type as SelectionElementType)
    : 'other';
}
