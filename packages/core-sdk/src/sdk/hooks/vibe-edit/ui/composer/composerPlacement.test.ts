/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import {
  clampComposerPosition,
  positionComposerByAnchor,
  type ComposerRect,
} from './composerPlacement.js';

const viewport: ComposerRect = { left: 0, top: 0, width: 1000, height: 800 };
const composer = { width: 400, height: 180 };

describe('positionComposerByAnchor', () => {
  it('places the composer beside the selected element when room exists on the right', () => {
    expect(
      positionComposerByAnchor({ left: 100, top: 200, width: 120, height: 60 }, composer, viewport)
    ).toEqual({ left: 232, top: 200 });
  });

  it('flips the composer to the left when the right edge would overflow', () => {
    expect(
      positionComposerByAnchor({ left: 800, top: 200, width: 120, height: 60 }, composer, viewport)
    ).toEqual({ left: 388, top: 200 });
  });

  it('keeps an anchored composer inside the viewport', () => {
    expect(
      positionComposerByAnchor({ left: 4, top: 760, width: 30, height: 30 }, composer, viewport)
    ).toEqual({ left: 46, top: 608 });
  });
});

describe('clampComposerPosition', () => {
  it('keeps a manually positioned composer reachable within the viewport', () => {
    expect(clampComposerPosition({ left: -20, top: 760 }, composer, viewport)).toEqual({
      left: 12,
      top: 608,
    });
    expect(clampComposerPosition({ left: 900, top: -20 }, composer, viewport)).toEqual({
      left: 588,
      top: 12,
    });
  });
});
