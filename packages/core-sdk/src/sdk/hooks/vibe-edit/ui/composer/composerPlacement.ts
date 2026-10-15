/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

export interface ComposerRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface ComposerPosition {
  left: number;
  top: number;
}

const EDGE_GAP_PX = 12;
const ANCHOR_GAP_PX = 12;

export function clampComposerPosition(
  position: ComposerPosition,
  composer: Pick<ComposerRect, 'width' | 'height'>,
  viewport: ComposerRect
): ComposerPosition {
  const maxLeft = Math.max(
    viewport.left + EDGE_GAP_PX,
    viewport.left + viewport.width - composer.width - EDGE_GAP_PX
  );
  const maxTop = Math.max(
    viewport.top + EDGE_GAP_PX,
    viewport.top + viewport.height - composer.height - EDGE_GAP_PX
  );
  return {
    left: Math.min(Math.max(position.left, viewport.left + EDGE_GAP_PX), maxLeft),
    top: Math.min(Math.max(position.top, viewport.top + EDGE_GAP_PX), maxTop),
  };
}

export function positionComposerByAnchor(
  anchor: ComposerRect,
  composer: Pick<ComposerRect, 'width' | 'height'>,
  viewport: ComposerRect
): ComposerPosition {
  const right = anchor.left + anchor.width + ANCHOR_GAP_PX;
  const left = anchor.left - composer.width - ANCHOR_GAP_PX;
  const fitsRight = right + composer.width <= viewport.left + viewport.width - EDGE_GAP_PX;
  return clampComposerPosition(
    { left: fitsRight ? right : left, top: anchor.top },
    composer,
    viewport
  );
}
