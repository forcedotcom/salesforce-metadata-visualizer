/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import {
  indexNodes,
  nodeToSpatialContext,
  buildContextsFromNodes,
} from '../selectionGraphEngine.js';
import type { SelectableNode } from '../selectionGraph.js';

const NODES: SelectableNode[] = [
  {
    id: 'object_acct',
    type: 'object',
    apiName: 'Account',
    attributes: { label: 'Account' },
    filePath: 'objects/Account/Account.object-meta.xml',
  },
  {
    id: 'field_industry',
    type: 'field',
    apiName: 'Industry',
    parentId: 'object_acct',
    attributes: { dataType: 'Picklist' },
    filePath: 'objects/Account/Account.object-meta.xml',
  },
];

describe('indexNodes', () => {
  it('keys nodes by id, first-wins on duplicates', () => {
    const dup: SelectableNode[] = [
      { id: 'x', type: 'object', apiName: 'First' },
      { id: 'x', type: 'object', apiName: 'Second' },
    ];
    expect(indexNodes(dup).get('x')?.apiName).toBe('First');
  });
});

describe('nodeToSpatialContext', () => {
  const byId = indexNodes(NODES);

  it('projects an object node', () => {
    expect(nodeToSpatialContext(NODES[0], byId)).toEqual({
      elementType: 'object',
      apiName: 'Account',
      attributes: { label: 'Account' },
      filePath: 'objects/Account/Account.object-meta.xml',
    });
  });

  it('resolves parentId to the parent node apiName (human-readable)', () => {
    const ctx = nodeToSpatialContext(NODES[1], byId);
    expect(ctx.parent).toBe('Account');
    expect(ctx).toMatchObject({ elementType: 'field', apiName: 'Industry' });
  });

  it('omits parent when the parent node is unknown', () => {
    const orphan: SelectableNode = { id: 'o', type: 'field', apiName: 'X', parentId: 'ghost' };
    expect(nodeToSpatialContext(orphan, byId).parent).toBeUndefined();
  });
});

describe('buildContextsFromNodes (the generic inverter)', () => {
  it('inverts selected ids to contexts by pure Map.get — no plugin resolver', () => {
    const ctxs = buildContextsFromNodes(
      [
        { type: 'field', id: 'field_industry' },
        { type: 'object', id: 'object_acct' },
      ],
      NODES
    );
    expect(ctxs.map((c) => c.apiName)).toEqual(['Industry', 'Account']);
  });

  it('skips unknown ids', () => {
    expect(buildContextsFromNodes([{ type: 'field', id: 'nope' }], NODES)).toEqual([]);
  });
});
