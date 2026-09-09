/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import * as vscode from 'vscode';
import { ILogger, ITelemetry, EditRequest, SpatialContext } from '@salesforce/metadata-core-sdk';
import { AgentBridge } from '../adapters/AgentBridge';

/** Caps for the untrusted SUBMIT_EDIT payload from the iframe. */
const MAX_PROMPT_LEN = 8192;
const MAX_FIELD_LEN = 512;
const MAX_ATTRS_JSON_LEN = 4096;
const MAX_ATTACHMENTS = 200;

/**
 * Host-side orchestration for the vibe-edit feature, kept OUT of
 * VSCodeVisualizationEngine so the engine's footprint is a single field plus a
 * couple of delegating calls. To turn vibe-edit off, stop constructing this and
 * remove those calls — no other engine logic changes.
 *
 * It owns delivering a SUBMIT_EDIT request from the iframe to the embedded
 * coding agent via the AgentBridge (with validation + telemetry) and the
 * AgentBridge lifecycle. SelectionGraph node computation lives in the framework
 * (VisualizationEngine.computeSelectableNodes); the engine reads those nodes off
 * the VisualizationResult, so this host does not recompute them.
 */
export class VibeEditHost {
  /** Delivers vibe-edit requests to the embedded coding agent (lazily created). */
  private agentBridge?: AgentBridge;

  constructor(
    private readonly logger: ILogger,
    private readonly telemetry: ITelemetry
  ) {}

  /**
   * Handle a SUBMIT_EDIT message payload from the plugin iframe: validate it,
   * then hand it to the AgentBridge which delivers it to the embedded
   * Agentforce Vibes agent via the single submitPrompt channel (auto-retry on a
   * transient miss, then a user-facing error — no clipboard fallback). Never throws.
   */
  async handleSubmitEdit(payload: unknown): Promise<void> {
    const request = this.sanitizeEditRequest(payload);
    if (!request) {
      return;
    }
    if (request.prompt.trim().length === 0) {
      vscode.window.showWarningMessage(
        'Enter a description of the change before sending to the agent.'
      );
      return;
    }

    if (!this.agentBridge) {
      this.agentBridge = new AgentBridge(this.logger);
    }

    this.telemetry.sendEvent('vibeEdit.submit', {
      attachmentCount: String(request.attachments.length),
    });

    const result = await this.agentBridge.submitEdit(request);
    this.logger.debug(`[VibeEdit] handoff delivered=${result.delivered} channel=${result.channel}`);
    this.telemetry.sendEvent('vibeEdit.handoff', {
      delivered: String(result.delivered),
      channel: result.channel,
    });
  }

  /**
   * Session-reset seam for vibe-edit: drop any conversationId the AgentBridge is
   * reusing so the next edit starts a fresh Agentforce Vibes conversation. The
   * engine calls this when a genuinely new edit session begins (fresh visualizer
   * panel). No-op if no submit has happened yet (bridge not created).
   */
  resetConversation(): void {
    this.agentBridge?.resetConversation();
  }

  /**
   * Validate + defensively bound an untrusted SUBMIT_EDIT payload from the iframe.
   *
   * The iframe is a plugin UI we don't fully control and its data derives from
   * user-authored metadata, so every field is treated as hostile: we type-check
   * each one, length-cap strings (a runaway `attributes` blob is `JSON.stringify`d
   * downstream and pasted into an agent prompt), and cap the attachment count.
   * Returns a normalized {@link EditRequest} (extra properties dropped), or null
   * if the payload can't be trusted — the caller then silently ignores it.
   */
  private sanitizeEditRequest(payload: unknown): EditRequest | null {
    if (!payload || typeof payload !== 'object') {
      return null;
    }
    const raw = payload as Record<string, unknown>;
    if (typeof raw.prompt !== 'string' || !Array.isArray(raw.attachments)) {
      this.logger.warn('Rejected malformed SUBMIT_EDIT payload');
      return null;
    }
    if (raw.attachments.length > MAX_ATTACHMENTS) {
      this.logger.warn(
        `Rejected SUBMIT_EDIT payload: ${raw.attachments.length} attachments exceeds cap of ${MAX_ATTACHMENTS}`
      );
      return null;
    }
    const attachments: SpatialContext[] = [];
    for (const item of raw.attachments) {
      const ctx = this.sanitizeContext(item);
      if (ctx) {
        attachments.push(ctx);
      }
    }
    return { prompt: this.cap(raw.prompt, MAX_PROMPT_LEN), attachments };
  }

  /** Validate + bound one SpatialContext; returns null if required fields are missing. */
  private sanitizeContext(item: unknown): SpatialContext | null {
    if (!item || typeof item !== 'object') {
      return null;
    }
    const raw = item as Record<string, unknown>;
    if (typeof raw.elementType !== 'string' || typeof raw.apiName !== 'string') {
      return null;
    }
    const ctx: SpatialContext = {
      elementType: this.cap(raw.elementType, MAX_FIELD_LEN),
      apiName: this.cap(raw.apiName, MAX_FIELD_LEN),
    };
    if (typeof raw.parent === 'string') {
      ctx.parent = this.cap(raw.parent, MAX_FIELD_LEN);
    }
    if (typeof raw.fileName === 'string') {
      ctx.fileName = this.cap(raw.fileName, MAX_FIELD_LEN);
    }
    if (typeof raw.filePath === 'string') {
      ctx.filePath = this.cap(raw.filePath, MAX_FIELD_LEN);
    }
    if (raw.attributes && typeof raw.attributes === 'object' && !Array.isArray(raw.attributes)) {
      // Keep attributes only if the serialized blob is within the cap — this is
      // what gets JSON.stringify'd into the agent prompt downstream.
      const json = JSON.stringify(raw.attributes);
      if (json.length <= MAX_ATTRS_JSON_LEN) {
        // Store a detached snapshot (parse of the JSON we just serialized), not the
        // caller's live object. This guarantees the downstream JSON.stringify in
        // AgentBridge.describeContext can't throw on a value mutated in after this
        // point (Symbol/BigInt/circular) — the snapshot is already known-serializable.
        ctx.attributes = JSON.parse(json) as Record<string, unknown>;
      } else {
        this.logger.warn('Dropped oversized attributes blob on SUBMIT_EDIT context');
      }
    }
    const loc = raw.sourceLocation;
    if (loc && typeof loc === 'object') {
      const l = loc as Record<string, unknown>;
      const { lineStart, lineEnd } = l;
      // Require non-negative integers: `typeof === 'number'` alone would let
      // NaN / Infinity / negatives / floats through and render as `lines: NaN-Infinity`.
      if (
        typeof lineStart === 'number' &&
        typeof lineEnd === 'number' &&
        Number.isInteger(lineStart) &&
        Number.isInteger(lineEnd) &&
        lineStart >= 0 &&
        lineEnd >= 0
      ) {
        ctx.sourceLocation = {
          lineStart,
          lineEnd,
          ...(typeof l.xpath === 'string' ? { xpath: this.cap(l.xpath, MAX_FIELD_LEN) } : {}),
        };
      }
    }
    return ctx;
  }

  /** Length-cap a string field (defense against unbounded prompt growth). */
  private cap(value: string, max: number): string {
    return value.length > max ? value.slice(0, max) : value;
  }
}
