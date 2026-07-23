/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import * as vscode from 'vscode';
import {
  ILogger,
  ITelemetry,
  PluginDataResponse,
  EditRequest,
} from '@salesforce/metadata-core-sdk';
import { AgentBridge } from '../adapters/AgentBridge';

/**
 * Host-side orchestration for the vibe-edit feature, kept OUT of
 * VSCodeVisualizationEngine so the engine's footprint is a single field plus a
 * couple of delegating calls. To turn vibe-edit off, stop constructing this and
 * remove those calls — no other engine logic changes.
 *
 * It owns two responsibilities and the AgentBridge lifecycle:
 *   1. SelectionGraph (C1): projecting a plugin's parsed data into normalized
 *      selectable nodes (when the parser opts in via `getSelectableNodes`).
 *   2. Delivering an APPLY_EDIT request from the iframe to the embedded coding
 *      agent via the AgentBridge (with validation + telemetry).
 */
export class VibeEditHost {
  /** Delivers vibe-edit requests to the embedded coding agent (lazily created). */
  private agentBridge?: AgentBridge;

  constructor(
    private readonly logger: ILogger,
    private readonly telemetry: ITelemetry
  ) {}

  /**
   * SelectionGraph (C1): if the plugin's parser opts in via `getSelectableNodes()`,
   * compute the normalized nodes once (host-side) so they can be carried to the
   * iframe with the data. Guarded so a throwing/absent hook never breaks render.
   */
  computeSelectableNodes(parser: unknown, data: unknown): PluginDataResponse['selectableNodes'] {
    try {
      const p = parser as {
        getSelectableNodes?: (d: unknown) => PluginDataResponse['selectableNodes'];
      };
      if (typeof p.getSelectableNodes === 'function') {
        return p.getSelectableNodes(data);
      }
    } catch (err) {
      this.logger.warn('getSelectableNodes() failed; selection graph unavailable', err);
    }
    return undefined;
  }

  /**
   * Handle an APPLY_EDIT message payload from the plugin iframe: validate it,
   * then hand it to the AgentBridge which delivers it to whatever coding agent
   * the host embeds (chat.open → clipboard fallback). Never throws.
   */
  async handleApplyEdit(payload: unknown): Promise<void> {
    if (!payload || typeof payload !== 'object') {
      return;
    }
    const request = payload as EditRequest;
    if (typeof request.prompt !== 'string' || !Array.isArray(request.attachments)) {
      this.logger.warn('Rejected malformed APPLY_EDIT payload');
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
}
