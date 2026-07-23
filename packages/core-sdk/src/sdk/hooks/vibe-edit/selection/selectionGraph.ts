/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

/**
 * SelectionGraph — the normalized, self-describing node contract (C1 + C4).
 *
 * A plugin's parser emits `SelectableNode[]` as it walks its own tree (which it
 * already does to render). The framework/host holds this flat, uniform array and
 * the selection engine resolves a selected DOM element to its node by a single
 * `Map.get(id)` — it never introspects the plugin's opaque parsed shape.
 *
 * This dissolves the consumption side of the shape-opacity blocker (B1) and, via
 * deterministic ids (C4), the FlexiPage `Math.random()` render-time-id wall (B3):
 * the DOM's `data-mv-id` is set to `node.id` at render time, so selection inverts
 * by lookup, never by re-deriving a plugin-invented encoding.
 *
 * What remains plugin-authored (the irreducible, one-time, feature-agnostic
 * residue): the parser must PROJECT its bespoke shape into these nodes (B1
 * production side) and supply a few Salesforce convention primitives (B2) —
 * `sfdxPath` below turns those primitives into the file path so the plugin never
 * hand-writes path strings.
 */

/**
 * One selectable element, normalized. `id` is stable + deterministic (see
 * {@link structuralId}) and is what the plugin renders as `data-mv-id`, so the
 * host can resolve a selection to its node without any plugin-side inverse.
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
  /** Metadata file this node lives in. Prefer computing via {@link sfdxPath}. */
  filePath?: string;
}

/**
 * Inputs for the shared, plugin-agnostic SFDX source-layout resolver. These are
 * the convention PRIMITIVES a plugin emits per node (data, not a callback); the
 * SFDX layout rule itself is universal and owned here, so the file-path string
 * is computed once in core-sdk rather than hand-built in each plugin (B2 paid
 * once).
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

/**
 * Compute the SFDX metadata file path for a node from its convention primitives.
 * Encapsulates the Salesforce source-format layout (`objects/<Api>/<Api>.object-meta.xml`,
 * decomposed fields at `objects/<Obj>/fields/<Field>.field-meta.xml`, inline
 * fields inheriting the object file) so no plugin hand-writes these strings.
 *
 * Returns undefined only when there isn't enough information to place the node;
 * callers may leave `filePath` unset (the agent can still locate by name).
 */
export function sfdxPath(input: SfdxPathInput): string | undefined {
  const objectsRoot = input.objectsRoot ?? 'objects';
  switch (input.type) {
    case 'object': {
      if (!input.apiName) {
        return undefined;
      }
      return `${objectsRoot}/${input.apiName}/${input.apiName}.object-meta.xml`;
    }
    case 'field': {
      const obj = input.parentApiName;
      if (!obj) {
        return undefined;
      }
      // Decomposed field: its own file. Inline field: the object's file.
      return input.decomposed && input.apiName
        ? `${objectsRoot}/${obj}/fields/${input.apiName}.field-meta.xml`
        : `${objectsRoot}/${obj}/${obj}.object-meta.xml`;
    }
    default:
      // Non-SFDX-object node kinds (flexipage regions/components, etc.) don't map
      // through this resolver — the plugin sets node.filePath directly.
      return undefined;
  }
}

/**
 * Deterministic 32-bit FNV-1a hash → zero-padded 8-char hex. Pure and
 * environment-independent (no Web/Node crypto), so the parser (host) and any
 * render-time consumer (iframe) compute identical ids.
 */
export function hashString(input: string): string {
  let hash = 0x811c9dc5; // FNV offset basis
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    // FNV prime (16777619) via shifts; >>> 0 keeps it unsigned 32-bit.
    hash = (hash + ((hash << 1) + (hash << 4) + (hash << 7) + (hash << 8) + (hash << 24))) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}

/**
 * Deterministic id from a node's position in the DATA tree — NOT the DOM. The
 * host is DOM-less, so the id must be derivable from parsed-data structure alone
 * (this is the C4 correction: the old DOM-based `inspectPath` could not be
 * reproduced host-side). Same inputs → same id at parse time and render time.
 *
 * The path is `<parentId>/<type>:<apiName>#<index>` where `index` disambiguates
 * same-(type,apiName) siblings under one parent. Callers pass a per-parent
 * running index (0 when apiName is already unique among siblings).
 *
 * @param parentId parent node's id ('' for a root)
 * @param type     node kind
 * @param apiName  node api name
 * @param index    sibling index disambiguator (default 0)
 */
export function structuralId(parentId: string, type: string, apiName: string, index = 0): string {
  return `${type}_${hashString(`${parentId}/${type}:${apiName}#${index}`)}`;
}
