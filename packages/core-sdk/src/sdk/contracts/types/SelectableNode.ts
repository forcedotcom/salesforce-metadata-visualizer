/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

/**
 * SelectionGraph node contracts (C1 + C4) — the normalized, self-describing
 * shape a plugin's parser emits so the host/engine can resolve a selected DOM
 * element to its node by `id` alone.
 *
 * These are the CONTRACT-layer types: `IMetadataParser.getSelectableNodes()`
 * lives in `contracts/`, the lowest SDK layer, so its return type must live here
 * too — importing it from the `hooks/` layer would drag the whole vibe-edit tree
 * into every plugin that implements the parser interface (and left the message
 * contract in {@link PluginDataResponse} duplicating the shape structurally to
 * avoid exactly that). The runtime helpers that operate on these types
 * (`sfdxPath`, `structuralId`, `hashString`) stay in the selection layer and are
 * re-exported from there alongside these types.
 */

/**
 * One selectable element, normalized. `id` is stable + deterministic (see
 * `structuralId`) and is what the plugin renders as `data-mv-id`, so the host
 * can resolve a selection to its node without any plugin-side inverse.
 */
export interface SelectableNode {
  /** Stable, deterministic id. Rendered as data-mv-id; the selection key. */
  id: string;
  /** Semantic element kind, e.g. 'object' | 'field' | 'region' | 'component'. */
  type: string;
  /** API name / human identifier surfaced to the agent (e.g. 'Account', 'Industry__c'). */
  apiName: string;
  /** id of the containing node, if any (the parent object of a field, etc.). */
  parentId?: string;
  /** Salient attributes worth surfacing to the agent (dataType, label, …). */
  attributes?: Record<string, unknown>;
  /** Metadata file this node lives in. Prefer computing via `sfdxPath`. */
  filePath?: string;
}

/**
 * Inputs for the shared, plugin-agnostic SFDX source-layout resolver. These are
 * the convention PRIMITIVES a plugin emits per node (data, not a callback); the
 * SFDX layout rule itself is universal and owned by `sfdxPath`, so the file-path
 * string is computed once in core-sdk rather than hand-built in each plugin (B2
 * paid once).
 */
export interface SfdxPathInput {
  /** Node kind — drives which SFDX file the node belongs to. */
  type: string;
  /** The node's own api name. */
  apiName: string;
  /** The parent object's api name (for fields attributed to their object file). */
  parentApiName?: string;
  /**
   * True if this is a decomposed field with its own `.field-meta.xml`. When
   * false/absent, a field inherits its parent object's `.object-meta.xml`.
   */
  decomposed?: boolean;
  /** Root of the objects tree in the SFDX source layout. Default: 'objects'. */
  objectsRoot?: string;
}
