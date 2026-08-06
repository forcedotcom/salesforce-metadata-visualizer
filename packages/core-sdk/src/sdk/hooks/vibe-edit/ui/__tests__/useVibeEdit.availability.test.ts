/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

/**
 * Feature-gate contract for useVibeEdit: the hook renders its UI (toggle /
 * overlay / panel) IFF the host forwarded at least one selectable node.
 * Absence of nodes = feature gated off (or unsupported) → the diagram is plain.
 *
 * This exercises the pure `isVibeEditAvailable` predicate the hook branches on,
 * matching the core-sdk convention of testing selection logic as pure funnels
 * (the package's jest project runs in a node env with no DOM / testing-library,
 * so the rendered hook itself is covered by the plugin's integration tests).
 */

import { isVibeEditAvailable } from '../useVibeEdit.js';
import type { SelectableNode } from '../../selection/selectionGraph.js';

const NODE: SelectableNode = { id: 'object_acct', type: 'object', apiName: 'Account' };

describe('isVibeEditAvailable (vibe-edit gate)', () => {
  it('is OFF when the host forwarded no nodes (gate closed / unsupported)', () => {
    expect(isVibeEditAvailable([])).toBe(false);
  });

  it('is ON when the host forwarded one or more nodes (gate open)', () => {
    expect(isVibeEditAvailable([NODE])).toBe(true);
    expect(isVibeEditAvailable([NODE, { ...NODE, id: 'field_name', type: 'field' }])).toBe(true);
  });
});
