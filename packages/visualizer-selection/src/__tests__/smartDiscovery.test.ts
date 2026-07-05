/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import { smartDiscoverElements } from '../selection/smartDiscovery.js';

describe('smartDiscoverElements', () => {
  it('emits descriptors for the standard semantic patterns', () => {
    const types = smartDiscoverElements().map((d) => d.type);
    expect(types).toEqual(expect.arrayContaining(['object', 'field', 'block', 'region']));
  });

  it('emits a descriptor for a NON-standard type declared via customBuildContext', () => {
    // Regression: FlexiPage's only selectable type is `node` (keyed on
    // data-node-id), which is NOT in the hardcoded standard list. Declaring a
    // customBuildContext for `node` must produce a `node` descriptor with the
    // conventional `[data-node-id]` selector, or FlexiPage selection is dead.
    const descriptors = smartDiscoverElements({
      customBuildContext: { node: () => ({ elementType: 'node', apiName: 'x' }) },
    });
    const nodeDescriptor = descriptors.find((d) => d.type === 'node');
    expect(nodeDescriptor).toBeDefined();
    expect(nodeDescriptor?.selector).toBe('[data-node-id]');
    expect(typeof nodeDescriptor?.buildContext).toBe('function');
  });

  it('reads the id from the conventional data-<type>-id attribute', () => {
    const descriptors = smartDiscoverElements({
      customBuildContext: { node: () => undefined },
    });
    const nodeDescriptor = descriptors.find((d) => d.type === 'node');
    const el = {
      dataset: { nodeId: 'root-3' },
    } as unknown as HTMLElement;
    expect(nodeDescriptor?.getId(el)).toBe('root-3');
  });

  it('does not duplicate a type that is both standard and in customBuildContext', () => {
    const descriptors = smartDiscoverElements({
      customBuildContext: { object: () => undefined },
    });
    const objectDescriptors = descriptors.filter((d) => d.type === 'object');
    expect(objectDescriptors).toHaveLength(1);
    // The customBuildContext is still wired onto the single object descriptor.
    expect(typeof objectDescriptors[0].buildContext).toBe('function');
  });
});
