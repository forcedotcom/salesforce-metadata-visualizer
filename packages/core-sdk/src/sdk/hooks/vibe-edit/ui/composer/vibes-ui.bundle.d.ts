/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

/**
 * Hand-written, SELF-CONTAINED type shim for the generated `vibes-ui.bundle.js`
 * (produced by scripts/vibes-ui/build-vibes-js.cjs). It is the TypeScript resolution
 * target for the composer's `import … from './vibes-ui.bundle.js'`.
 *
 * Why not re-export the types from `@forcedotcom/vibes-ui/select-to-edit`?
 * Because that bare specifier would then appear in core-sdk's EMITTED `.d.ts`,
 * and any downstream consumer that typechecks against core-sdk (the plugins repo)
 * would be forced to install @forcedotcom/vibes-ui + its private registry just to
 * resolve types — exactly the coupling the pre-bundling strategy exists to avoid.
 * By mirroring the small public surface here (importing only from `react`), both
 * the runtime (bundled JS) and the types stay fully local to core-sdk.
 *
 * These mirror @forcedotcom/vibes-ui@7.6.0's `select-to-edit` public contracts;
 * keep in sync when the vibes-ui version bumps (same cadence as regenerating the
 * bundle). Only the members the composer actually consumes are declared.
 */

import type { MutableRefObject, ReactNode, JSX } from 'react';

/** An element describing itself to the Select-to-Edit layer. */
export interface ElementContext {
  /** Stable unique id. */
  elementId: string;
  /** Semantic kind ("object" | "field" | "edge" | …), host-defined. */
  elementType: string;
  /** Structured payload the agent receives as context. */
  elementData: Record<string, unknown>;
  /** Human-readable name shown in chips/mentions. */
  label: string;
  /** Screen-space rect used to anchor overlays and the popover. */
  boundingBox: { x: number; y: number; width: number; height: number };
}

/** Where an edit is routed, passed to the host via `onEdit`. */
export type ChatTarget = { kind: 'new' } | { kind: 'existing'; id: string; label: string };

/** The live drag rectangle during marquee selection, in screen space. */
export interface MarqueeState {
  isActive: boolean;
  start: { x: number; y: number } | null;
  end: { x: number; y: number } | null;
}

/**
 * Host edit handler. Receives the selected elements, the instruction, and the
 * routing target. The "applying" shimmer holds while the promise is pending,
 * flips to success on resolve, and on reject reopens the composer with the draft
 * restored. Resolve the first (`{ kind: 'new' }`) edit with `{ chatId }` to route
 * later edits back into the same chat via `{ kind: 'existing', … }`.
 */
export type OnEdit = (
  elements: ElementContext[],
  instruction: string,
  options?: { chatTarget: ChatTarget }
) => Promise<void | { chatId?: string; chatLabel?: string }>;

/** The Select-to-Edit context value returned by {@link useSelectToEdit}. */
export interface SelectToEditContextValue {
  isActive: boolean;
  selectedElements: ElementContext[];
  hoveredElement: string | null;
  marquee: MarqueeState;
  pendingSelection: Set<string>;
  processingIds: string[];
  successIds: string[];
  elementRegistry: MutableRefObject<Map<string, ElementContext>>;
  /** Live DOM nodes for selectable elements, so overlays can track pan/scroll. */
  nodeRegistry: MutableRefObject<Map<string, HTMLElement>>;
  setIsActive: (active: boolean) => void;
  startProcessingPulse: (elementIds: string[]) => void;
  showEditSuccess: (elementIds: string[]) => void;
  clearProcessing: () => void;
  clearSuccess: () => void;
  selectElement: (element: ElementContext, multiSelect?: boolean) => void;
  deselectElement: (elementId: string) => void;
  clearSelection: () => void;
  setHoveredElement: (elementId: string | null) => void;
  startMarquee: (point: { x: number; y: number }) => void;
  updateMarquee: (point: { x: number; y: number }) => void;
  endMarquee: (point: { x: number; y: number }, shouldClearIfSmall?: boolean) => void;
  registerElement: (element: ElementContext) => void;
  unregisterElement: (elementId: string) => void;
  onEdit?: OnEdit;
  editChatStarted: boolean;
  markEditChatStarted: () => void;
}

export interface SelectToEditProviderProps {
  children: ReactNode;
  /** Host edit handler. When omitted, the mode stays inert. */
  onEdit?: OnEdit;
}

/**
 * Wraps a surface and owns all Select-to-Edit state (armed / hovered / selected
 * and the applying → successful lifecycle). Mounts ProcessingPulseOverlay once.
 */
export declare function SelectToEditProvider(props: SelectToEditProviderProps): JSX.Element;

/** The floating edit composer; renders nothing when nothing is selected. */
export declare function EditPopover(): JSX.Element | null;

/** Reads the Select-to-Edit state. Throws outside a {@link SelectToEditProvider}. */
export declare function useSelectToEdit(): SelectToEditContextValue;
