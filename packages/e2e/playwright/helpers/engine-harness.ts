/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

/**
 * E2E BASELINE (PRs touching this get the `e2e:tests-changed` label) — the iframe round-trip harness.
 *
 * Builds a real `WebVisualizationEngine` over the committed fixture workspace,
 * then serves three things over `node:http`:
 *   GET /        → parent.html (hosts the plugin iframe + the host relay)
 *   GET /bundle  → the engine's `visualizeMetadata()` HTML bundle
 *   GET /data    → the `PLUGIN_DATA_RESPONSE` payload for the active file
 *
 * The parent relay answers the bundle's `REQUEST_PLUGIN_DATA` from /data, the
 * same contract the browser-platform service uses in production.
 */
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { PluginDataResponse } from '@salesforce/metadata-core-sdk';
import {
  createWebVisualizationEngine,
  type WebVisualizationEngine,
} from '@salesforce/metadata-visualizer-web';
import { NodeFileSystem } from './node-file-system.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));

/** Absolute path to the committed fixture sfdx workspace. */
export const FIXTURE_ROOT = path.resolve(HERE, '../../test-data/metadata');

/**
 * The `PLUGIN_DATA_RESPONSE.payload` the bundle resolves with: core-sdk's own
 * contract type, so a contract change breaks typecheck here, not silently.
 */
export type ParsedResponse = PluginDataResponse;

/** Build an engine wired to the fixture workspace (real parse path). */
export function createEngine(): Promise<WebVisualizationEngine> {
  return createWebVisualizationEngine({ fileSystem: new NodeFileSystem(FIXTURE_ROOT) });
}

/**
 * Parse `filePath` through the engine and shape the host response envelope.
 * Throws if the parse errored — a round-trip test wants a valid payload.
 */
export async function parsedResponse(
  engine: WebVisualizationEngine,
  filePath: string
): Promise<ParsedResponse> {
  const outcome = await engine.getParsedMetadata(filePath);
  if (!outcome.result) {
    throw new Error(`getParsedMetadata failed for ${filePath}: ${outcome.error?.message}`);
  }
  return {
    data: outcome.result.data,
    context: { kind: 'file', filePath, fileName: path.basename(filePath) },
    fileId: `${filePath}@1`,
    // Forwarded as-is from the parse result; their presence turns vibe-edit on.
    selectableNodes: outcome.result.selectableNodes,
  };
}

export interface Harness {
  /** URL of the parent page (the iframe host). */
  readonly url: string;
  close(): Promise<void>;
}

/** Start the harness server on an ephemeral port serving one bundle + data payload. */
export async function startHarness(init: {
  bundleHtml: string;
  data: ParsedResponse;
}): Promise<Harness> {
  const parentHtml = await readFile(path.join(HERE, 'parent.html'), 'utf-8');

  const server = http.createServer((req, res) => {
    const url = (req.url || '/').split('?')[0];
    if (url === '/') {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      res.end(parentHtml);
    } else if (url === '/bundle') {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      res.end(init.bundleHtml);
    } else if (url === '/data') {
      res.writeHead(200, { 'content-type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify(init.data));
    } else {
      res.writeHead(404, { 'content-type': 'text/plain' });
      res.end('not found');
    }
  });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;

  return {
    url: `http://127.0.0.1:${port}/`,
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };
}
