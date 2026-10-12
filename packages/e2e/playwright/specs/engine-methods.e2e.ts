/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

/**
 * E2E BASELINE (PRs touching this get the `e2e:tests-changed` label) — the engine-method seam spec.
 *
 * Drives the five public methods of the real `WebVisualizationEngine` over the
 * committed fixture workspace: getPlugin, visualizeMetadata, getParsedMetadata,
 * getUpdatedParsedMetadata, dispose. No browser — this is the JS-side contract
 * (structured errors instead of throws, the update-message shape, dispose
 * blocking further use). The round-trip through a real iframe lives in
 * bundle-roundtrip.e2e.ts.
 */
import { test, expect } from '@playwright/test';
import path from 'node:path';
import { ErrorCategory, WebviewMessageType } from '@salesforce/metadata-core-sdk';
import { createEngine, FIXTURE_ROOT } from '../helpers/engine-harness.js';

const D = 'force-app/main/default';
const SCHEMA_FILE = path.join(
  FIXTURE_ROOT,
  `${D}/objects/SchemaTestA__c/SchemaTestA__c.object-meta.xml`
);
const MALFORMED_FILE = path.join(FIXTURE_ROOT, `${D}/flexipages/Malformed.flexipage-meta.xml`);

test.describe('getPlugin', () => {
  test('resolves the owning plugin for a supported file', async () => {
    const engine = await createEngine();
    try {
      const info = engine.getPlugin(SCHEMA_FILE);
      expect(info?.id).toBe('schema');
      expect(Array.isArray(info?.filePatterns)).toBe(true);
    } finally {
      engine.dispose();
    }
  });

  test('returns null for an unsupported file', async () => {
    const engine = await createEngine();
    try {
      expect(engine.getPlugin('/nope/thing.unknown')).toBeNull();
    } finally {
      engine.dispose();
    }
  });
});

test.describe('visualizeMetadata', () => {
  test('empty pluginId → Validation error, never throws', async () => {
    const engine = await createEngine();
    try {
      const { bundle, error } = await engine.visualizeMetadata('');
      expect(bundle).toBeNull();
      expect(error?.category).toBe(ErrorCategory.Validation);
      expect(error?.message).toMatch(/null or empty/i);
    } finally {
      engine.dispose();
    }
  });

  test('whitespace-only pluginId → Validation error', async () => {
    const engine = await createEngine();
    try {
      const { bundle, error } = await engine.visualizeMetadata('   ');
      expect(bundle).toBeNull();
      expect(error?.category).toBe(ErrorCategory.Validation);
    } finally {
      engine.dispose();
    }
  });

  test('unknown pluginId → Configuration error', async () => {
    const engine = await createEngine();
    try {
      const { bundle, error } = await engine.visualizeMetadata('not-a-real-plugin');
      expect(bundle).toBeNull();
      expect(error?.category).toBe(ErrorCategory.Configuration);
    } finally {
      engine.dispose();
    }
  });

  test('invalid theme → Validation error before any asset read', async () => {
    const engine = await createEngine();
    try {
      // `theme` is typed; cast an invalid runtime value to reach the guard.
      const { bundle, error } = await engine.visualizeMetadata('schema', { theme: 'foo' } as never);
      expect(bundle).toBeNull();
      expect(error?.category).toBe(ErrorCategory.Validation);
      expect(error?.message).toBe('Invalid theme: foo');
    } finally {
      engine.dispose();
    }
  });

  test('default theme → self-contained, cacheable HTML bundle', async () => {
    const engine = await createEngine();
    try {
      const { bundle, error } = await engine.visualizeMetadata('schema');
      expect(error).toBeNull();
      expect(bundle).not.toBeNull();
      expect(bundle?.contentType).toBe('text/html; charset=utf-8');
      expect(bundle?.cacheControl).toBe('public, max-age=86400');
      // Bootstrap must be injected so the iframe can postMessage to its host.
      expect(bundle?.body).toContain('__ExtensionHostPostMessage');
    } finally {
      engine.dispose();
    }
  });

  test('light theme → bundle, no error', async () => {
    const engine = await createEngine();
    try {
      const { bundle, error } = await engine.visualizeMetadata('schema', { theme: 'light' });
      expect(error).toBeNull();
      expect(bundle).not.toBeNull();
    } finally {
      engine.dispose();
    }
  });
});

test.describe('getParsedMetadata', () => {
  test('empty path → Validation error, never throws', async () => {
    const engine = await createEngine();
    try {
      const outcome = await engine.getParsedMetadata('');
      expect(outcome.result).toBeNull();
      expect(outcome.error?.category).toBe(ErrorCategory.Validation);
    } finally {
      engine.dispose();
    }
  });

  test('real metadata → parsed result tagged with the file source', async () => {
    const engine = await createEngine();
    try {
      const outcome = await engine.getParsedMetadata(SCHEMA_FILE);
      expect(outcome.error).toBeNull();
      expect(outcome.result?.data).toBeTruthy();
      expect(outcome.result?.source).toEqual({ kind: 'file', filePath: SCHEMA_FILE });
    } finally {
      engine.dispose();
    }
  });

  test('schema parse reads sibling objects through the host IFileSystem', async () => {
    const engine = await createEngine();
    try {
      const outcome = await engine.getParsedMetadata(SCHEMA_FILE);
      // Description__c exists only under SchemaTestB__c/fields: the parser had to
      // scan the project through the host's IFileSystem to find it.
      expect(JSON.stringify(outcome.result?.data)).toContain('Description__c');
    } finally {
      engine.dispose();
    }
  });

  test('malformed file → structured Parsing error, never throws', async () => {
    const engine = await createEngine();
    try {
      const outcome = await engine.getParsedMetadata(MALFORMED_FILE);
      expect(outcome.result).toBeNull();
      expect(outcome.error?.category).toBe(ErrorCategory.Parsing);
    } finally {
      engine.dispose();
    }
  });
});

test.describe('getUpdatedParsedMetadata', () => {
  test('real metadata → a trusted PLUGIN_DATA_UPDATE message', async () => {
    const engine = await createEngine();
    try {
      const { error, pluginDataUpdateMessage } = await engine.getUpdatedParsedMetadata(SCHEMA_FILE);
      expect(error).toBeNull();
      expect(pluginDataUpdateMessage?.type).toBe(WebviewMessageType.PLUGIN_DATA_UPDATE);
      expect(pluginDataUpdateMessage?.payload.context).toEqual({
        kind: 'file',
        filePath: SCHEMA_FILE,
        fileName: 'SchemaTestA__c.object-meta.xml',
      });
      // fileId is `<filePath>@<seq>`, seq starts at 1 for a fresh engine.
      expect(pluginDataUpdateMessage?.payload.fileId).toBe(`${SCHEMA_FILE}@1`);
      expect(pluginDataUpdateMessage?.payload.data).toBeTruthy();
      // Forwarded on the update path too, so vibe-edit stays on after a live update.
      expect(pluginDataUpdateMessage?.payload.selectableNodes?.length).toBeGreaterThan(0);
    } finally {
      engine.dispose();
    }
  });

  test('rapid updates for one file get unique, ordered fileIds', async () => {
    const engine = await createEngine();
    try {
      const burst = await Promise.all(
        [1, 2, 3].map(() => engine.getUpdatedParsedMetadata(SCHEMA_FILE))
      );
      const ids = burst.map((r) => r.pluginDataUpdateMessage?.payload.fileId).sort();
      expect(ids).toEqual([1, 2, 3].map((n) => `${SCHEMA_FILE}@${n}`));
      const next = await engine.getUpdatedParsedMetadata(SCHEMA_FILE);
      expect(next.pluginDataUpdateMessage?.payload.fileId).toBe(`${SCHEMA_FILE}@4`);
    } finally {
      engine.dispose();
    }
  });
});

test.describe('dispose', () => {
  test('is idempotent and blocks all further engine use', async () => {
    const engine = await createEngine();
    engine.dispose();
    engine.dispose(); // second call must be a safe no-op

    await expect(engine.visualizeMetadata('schema')).rejects.toThrow(/disposed/i);
    await expect(engine.getParsedMetadata(SCHEMA_FILE)).rejects.toThrow(/disposed/i);
    await expect(engine.getUpdatedParsedMetadata(SCHEMA_FILE)).rejects.toThrow(/disposed/i);
  });
});
