/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import { buildSelectionSnapshot } from '../vibeEditKernel.js';
import type { SelectableNode } from '../../selection/selectionGraph.js';

const NODES: SelectableNode[] = [
  {
    id: 'object_acct',
    type: 'object',
    apiName: 'Account',
    attributes: { label: 'Account' },
    filePath: 'objects/Account/Account.object-meta.xml',
  },
];

const BASE = {
  sessionId: 's1',
  revision: 1,
  items: [{ type: 'object', id: 'object_acct' }],
  nodes: NODES,
};

describe('buildSelectionSnapshot anchor', () => {
  it('carries the anchor through when one is measured', () => {
    const anchor = { x: 10, y: 20, width: 30, height: 40 };
    expect(buildSelectionSnapshot({ ...BASE, anchor }).anchor).toEqual(anchor);
  });

  it('omits the anchor key when none is measured', () => {
    expect('anchor' in buildSelectionSnapshot({ ...BASE, anchor: null })).toBe(false);
    expect('anchor' in buildSelectionSnapshot(BASE)).toBe(false);
  });

  it('does not let geometry change the selection hash', () => {
    const a = buildSelectionSnapshot({ ...BASE, anchor: { x: 0, y: 0, width: 1, height: 1 } });
    const b = buildSelectionSnapshot({ ...BASE, anchor: { x: 99, y: 99, width: 5, height: 5 } });
    expect(a.selectionHash).toBe(b.selectionHash);
  });
});
