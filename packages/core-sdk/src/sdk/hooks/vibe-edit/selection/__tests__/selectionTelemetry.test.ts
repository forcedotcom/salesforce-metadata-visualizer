/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import { TelemetryBuffer } from '../../../../utils/telemetry/telemetryBuffer';
import {
  parseTelemetryEvent,
  type TelemetryEventPayload,
} from '../../../../utils/telemetry/telemetryEvents';
import {
  diffSelection,
  recordSelectionDiff,
  selectionTypeMap,
  shouldReportAbandon,
} from '../selectionTelemetry';
import type { SelectedItem } from '../types';

const field = (id: string): SelectedItem => ({ type: 'field', id });
const object = (id: string): SelectedItem => ({ type: 'object', id });

describe('selectionTypeMap', () => {
  it('keys by type::id and keeps the type', () => {
    const map = selectionTypeMap([field('Account::Name'), object('Account')]);
    expect(map.get('field::Account::Name')).toBe('field');
    expect(map.get('object::Account')).toBe('object');
    expect(map.size).toBe(2);
  });

  it('treats the same id under two types as two items', () => {
    expect(selectionTypeMap([field('X'), object('X')]).size).toBe(2);
  });
});

describe('diffSelection', () => {
  it('reports adds when going from empty to a selection', () => {
    const diff = diffSelection(new Map(), [field('A'), object('B')]);
    expect(diff).toEqual({ added: ['field', 'object'], removed: [] });
  });

  it('reports removes when the selection is cleared', () => {
    const prev = selectionTypeMap([field('A'), object('B')]);
    expect(diffSelection(prev, [])).toEqual({ added: [], removed: ['field', 'object'] });
  });

  it('reports nothing when the selection is unchanged, regardless of order', () => {
    const prev = selectionTypeMap([field('A'), object('B')]);
    expect(diffSelection(prev, [object('B'), field('A')])).toEqual({ added: [], removed: [] });
  });

  it('reports a replace as removes of the old items plus adds of the new ones', () => {
    const prev = selectionTypeMap([field('A')]);
    expect(diffSelection(prev, [object('B')])).toEqual({ added: ['object'], removed: ['field'] });
  });

  it('reports only the delta when the selection grows or shrinks', () => {
    const prev = selectionTypeMap([field('A'), field('B')]);
    expect(diffSelection(prev, [field('A'), field('B'), field('C')])).toEqual({
      added: ['field'],
      removed: [],
    });
    expect(diffSelection(prev, [field('A')])).toEqual({ added: [], removed: ['field'] });
  });

  it('counts a duplicate key in the next selection once', () => {
    expect(diffSelection(new Map(), [field('A'), field('A')])).toEqual({
      added: ['field'],
      removed: [],
    });
  });
});

describe('shouldReportAbandon', () => {
  it.each([
    // submitted, attachmentCount, hadText, expected
    [false, 0, false, false],
    [false, 1, false, true],
    [false, 0, true, true],
    [false, 3, true, true],
    [true, 0, false, false],
    [true, 3, true, false],
  ])(
    'submitted=%p attachments=%p hadText=%p -> %p',
    (submitted, attachmentCount, hadText, expected) => {
      expect(shouldReportAbandon({ submitted, attachmentCount, hadText })).toBe(expected);
    }
  );
});

describe('recordSelectionDiff', () => {
  let sent: TelemetryEventPayload[];
  let buffer: TelemetryBuffer;

  beforeEach(() => {
    sent = [];
    buffer = new TelemetryBuffer((payload) => sent.push(payload));
  });

  it('buffers one count per changed element, bucketed by action and type', () => {
    recordSelectionDiff(buffer, { added: ['field', 'field', 'object'], removed: ['field'] });
    buffer.flush();

    const find = (action: string, elementType: string) =>
      sent.find((p) => p.properties.action === action && p.properties.elementType === elementType)
        ?.measurements.count;
    expect(find('add', 'field')).toBe(2);
    expect(find('add', 'object')).toBe(1);
    expect(find('remove', 'field')).toBe(1);
    expect(sent).toHaveLength(3);
    sent.forEach((payload) => expect(parseTelemetryEvent(payload)).not.toBeNull());
  });

  it('buckets a third-party element type as other and never names it', () => {
    recordSelectionDiff(buffer, { added: ['acme-custom-widget'], removed: [] });
    buffer.flush();

    expect(sent).toHaveLength(1);
    expect(sent[0].properties).toEqual({ action: 'add', elementType: 'other' });
    expect(JSON.stringify(sent)).not.toContain('acme');
  });

  it('does nothing for an empty diff', () => {
    recordSelectionDiff(buffer, { added: [], removed: [] });
    buffer.flush();
    expect(sent).toHaveLength(0);
  });
});

describe('telemetry privacy (sentinel)', () => {
  it('never lets ids, api names, paths, attributes or prompt text reach a payload', () => {
    // Everything but `type` and `id` is out of reach of the helpers by type, so
    // the fixtures carry the sentinel data a real SelectableNode would.
    const sensitive = {
      type: 'field',
      id: 'SENTINEL_ID::SENTINEL_API__c',
      apiName: 'SENTINEL_API__c',
      filePath: '/SENTINEL/path',
      parentId: 'SENTINEL_PARENT',
      attributes: { label: 'SENTINEL_LABEL' },
    };
    const customType = { ...sensitive, type: 'SENTINEL_TYPE' };
    const prompt = 'SENTINEL PROMPT';

    const sent: TelemetryEventPayload[] = [];
    const buffer = new TelemetryBuffer((payload) => sent.push(payload));

    recordSelectionDiff(buffer, diffSelection(new Map(), [sensitive, customType]));
    recordSelectionDiff(buffer, diffSelection(selectionTypeMap([sensitive, customType]), []));
    buffer.emitNow('vibeEdit.selectMode', { action: 'enter' });
    if (shouldReportAbandon({ submitted: false, attachmentCount: 2, hadText: prompt.length > 0 })) {
      // Only the boolean and the count are ever passed along, never the text.
      buffer.emitNow('vibeEdit.promptAbandoned', { hadText: 'true' }, { attachmentCount: 2 });
    }
    buffer.flush();

    expect(sent.length).toBeGreaterThan(0);
    expect(JSON.stringify(sent)).not.toContain('SENTINEL');
    sent.forEach((payload) => expect(parseTelemetryEvent(payload)).not.toBeNull());
  });
});
