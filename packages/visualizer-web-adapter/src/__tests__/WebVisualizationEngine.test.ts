/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import { ErrorCategory, WebviewMessageType } from '@salesforce/metadata-core-sdk';
import type { PluginError } from '@salesforce/metadata-core-sdk';
import { WebVisualizationEngine } from '../WebVisualizationEngine.js';
import type { WebVisualizationEngineDeps } from '../WebVisualizationEngine.js';
import type { BundledPluginAssetReader } from '../pluginAssets/BundledPluginAssetReader.js';

interface FakePlugin {
  metadata: {
    id: string;
    name: string;
    filePatterns?: readonly string[];
    priority?: number;
  };
}

type Listener = (err: PluginError) => void;

interface ListenerEntry {
  callback: Listener;
  invocationId?: string;
}

/**
 * Minimal stand-in for the framework's ErrorManager. The web adapter only
 * uses two methods: `onErrorReported` and `reportError`. We reproduce just
 * enough to drive the per-invocation filter behavior.
 */
class FakeErrorManager {
  private listeners: ListenerEntry[] = [];

  onErrorReported(callback: Listener, options?: { invocationId?: string }): () => void {
    const entry: ListenerEntry = { callback, invocationId: options?.invocationId };
    this.listeners.push(entry);
    return () => {
      this.listeners = this.listeners.filter((e) => e !== entry);
    };
  }

  reportError(error: PluginError, invocationId?: string): void {
    for (const entry of this.listeners) {
      // Filtered listeners only fire for matching invocation IDs.
      if (entry.invocationId !== undefined && entry.invocationId !== invocationId) {
        continue;
      }
      entry.callback(error);
    }
  }

  listenerCount(): number {
    return this.listeners.length;
  }
}

/**
 * Stub framework: configurable visualize() result + matching reportError side-effect.
 */
function makeFramework(opts: {
  errorManager: FakeErrorManager;
  visualize?: (filePath: string, invocationId?: string) => Promise<unknown>;
  disposeSpy?: jest.Mock;
}): WebVisualizationEngineDeps['framework'] {
  return {
    getErrorManager: () => opts.errorManager,
    visualize: opts.visualize ?? (async () => null),
    dispose: opts.disposeSpy ?? jest.fn(),
  } as unknown as WebVisualizationEngineDeps['framework'];
}

function makePluginManager(plugins: FakePlugin[]): {
  findVisualizerPluginForFile: jest.Mock;
  getAllVisualizerPlugins: jest.Mock;
} {
  return {
    findVisualizerPluginForFile: jest.fn((file: string) => {
      return (
        plugins.find((p) =>
          (p.metadata.filePatterns ?? []).some((pat) => file.endsWith(pat.replace(/^\*/, '')))
        ) ?? null
      );
    }),
    getAllVisualizerPlugins: jest.fn(() => plugins),
  };
}

function makeAssetReader(
  overrides: Partial<BundledPluginAssetReader> = {}
): BundledPluginAssetReader {
  return {
    readPluginIndexHtml: jest.fn().mockResolvedValue('<html><head></head><body></body></html>'),
    readDesignSystemCss: jest.fn().mockResolvedValue('/* platform css */'),
    readPluginAsset: jest.fn().mockResolvedValue(new TextEncoder().encode('')),
    ...overrides,
  } as unknown as BundledPluginAssetReader;
}

describe('WebVisualizationEngine', () => {
  describe('visualizeMetadata', () => {
    it('returns a validation error for empty pluginId', async () => {
      const errorManager = new FakeErrorManager();
      const engine = new WebVisualizationEngine({
        framework: makeFramework({ errorManager }),
        pluginManager: makePluginManager([]) as never,
        pluginAssetReader: makeAssetReader(),
      });

      const { bundle, error } = await engine.visualizeMetadata('');

      expect(bundle).toBeNull();
      expect(error?.category).toBe(ErrorCategory.Validation);
      expect(error?.message).toMatch(/null or empty/i);
    });

    it('returns a validation error for whitespace-only pluginId', async () => {
      const errorManager = new FakeErrorManager();
      const engine = new WebVisualizationEngine({
        framework: makeFramework({ errorManager }),
        pluginManager: makePluginManager([]) as never,
        pluginAssetReader: makeAssetReader(),
      });

      const { bundle, error } = await engine.visualizeMetadata('   ');

      expect(bundle).toBeNull();
      expect(error?.category).toBe(ErrorCategory.Validation);
    });

    it('returns Configuration error when plugin is not registered', async () => {
      const errorManager = new FakeErrorManager();
      const engine = new WebVisualizationEngine({
        framework: makeFramework({ errorManager }),
        pluginManager: makePluginManager([
          { metadata: { id: 'flexipage', name: 'Flexipage' } },
        ]) as never,
        pluginAssetReader: makeAssetReader(),
      });

      const { bundle, error } = await engine.visualizeMetadata('unknown-plugin');

      expect(bundle).toBeNull();
      expect(error?.category).toBe(ErrorCategory.Configuration);
    });

    it('produces a self-contained HTML bundle for a known plugin', async () => {
      const errorManager = new FakeErrorManager();
      const engine = new WebVisualizationEngine({
        framework: makeFramework({ errorManager }),
        pluginManager: makePluginManager([{ metadata: { id: 'schema', name: 'Schema' } }]) as never,
        pluginAssetReader: makeAssetReader(),
      });

      const { bundle, error } = await engine.visualizeMetadata('schema');

      expect(error).toBeNull();
      expect(bundle).not.toBeNull();
      expect(bundle?.contentType).toBe('text/html; charset=utf-8');
      // Body varies by (pluginId, theme) at a stable URL, so the bundle is
      // cacheable for a day but must stay revalidatable — no `immutable`.
      expect(bundle?.cacheControl).toBe('public, max-age=86400');
      // Bootstrap script must be injected so the iframe can postMessage
      expect(bundle?.body).toContain('__ExtensionHostPostMessage');
    });

    it('reads the default (unthemed) design system CSS when no theme is given', async () => {
      const errorManager = new FakeErrorManager();
      const readDesignSystemCss = jest.fn().mockResolvedValue('/* platform css */');
      const engine = new WebVisualizationEngine({
        framework: makeFramework({ errorManager }),
        pluginManager: makePluginManager([{ metadata: { id: 'schema', name: 'Schema' } }]) as never,
        pluginAssetReader: makeAssetReader({
          readDesignSystemCss,
        } as Partial<BundledPluginAssetReader>),
      });

      const { bundle, error } = await engine.visualizeMetadata('schema');

      expect(error).toBeNull();
      expect(bundle).not.toBeNull();
      // Undefined theme preserves the pre-theme dark-fallback path.
      expect(readDesignSystemCss).toHaveBeenCalledWith(undefined);
    });

    it('threads a valid theme through to the design system CSS reader', async () => {
      const errorManager = new FakeErrorManager();
      const readDesignSystemCss = jest.fn().mockResolvedValue('/* light css */');
      const engine = new WebVisualizationEngine({
        framework: makeFramework({ errorManager }),
        pluginManager: makePluginManager([{ metadata: { id: 'schema', name: 'Schema' } }]) as never,
        pluginAssetReader: makeAssetReader({
          readDesignSystemCss,
        } as Partial<BundledPluginAssetReader>),
      });

      const { bundle, error } = await engine.visualizeMetadata('schema', { theme: 'light' });

      expect(error).toBeNull();
      expect(bundle).not.toBeNull();
      expect(readDesignSystemCss).toHaveBeenCalledWith('light');
    });

    it('rejects an unknown theme with a Validation error before touching assets', async () => {
      const errorManager = new FakeErrorManager();
      const readPluginIndexHtml = jest.fn();
      const readDesignSystemCss = jest.fn();
      const engine = new WebVisualizationEngine({
        framework: makeFramework({ errorManager }),
        pluginManager: makePluginManager([{ metadata: { id: 'schema', name: 'Schema' } }]) as never,
        pluginAssetReader: makeAssetReader({
          readPluginIndexHtml,
          readDesignSystemCss,
        } as Partial<BundledPluginAssetReader>),
      });

      // `theme` is typed, so an invalid runtime value must be cast to reach the guard.
      const { bundle, error } = await engine.visualizeMetadata('schema', {
        theme: 'foo',
      } as never);

      expect(bundle).toBeNull();
      expect(error?.category).toBe(ErrorCategory.Validation);
      expect(error?.message).toBe('Invalid theme: foo');
      // Short-circuit: no asset read is attempted for an invalid theme.
      expect(readPluginIndexHtml).not.toHaveBeenCalled();
      expect(readDesignSystemCss).not.toHaveBeenCalled();
    });

    describe('locale', () => {
      const makeEngine = (reader = makeAssetReader()) =>
        new WebVisualizationEngine({
          framework: makeFramework({ errorManager: new FakeErrorManager() }),
          pluginManager: makePluginManager([
            { metadata: { id: 'schema', name: 'Schema' } },
          ]) as never,
          pluginAssetReader: reader,
        });

      it.each([
        ['fr', '<html lang="fr" dir="ltr"'],
        ['pt_BR', '<html lang="pt-BR" dir="ltr"'],
        ['zh_CN', '<html lang="zh-CN" dir="ltr"'],
        ['ar', '<html lang="ar" dir="rtl"'],
        ['he', '<html lang="he" dir="rtl"'],
      ])('stamps lang and dir on the bundle for locale %s', async (locale, expected) => {
        const { bundle, error } = await makeEngine().visualizeMetadata('schema', { locale });

        expect(error).toBeNull();
        expect(bundle?.body).toContain(expected);
      });

      it('leaves the document untouched when no locale is given', async () => {
        const { bundle } = await makeEngine().visualizeMetadata('schema');

        expect(bundle?.body).not.toContain('lang=');
      });

      it('rejects a malformed locale before touching assets', async () => {
        const readPluginIndexHtml = jest.fn();
        const engine = makeEngine(
          makeAssetReader({ readPluginIndexHtml } as Partial<BundledPluginAssetReader>)
        );

        const { bundle, error } = await engine.visualizeMetadata('schema', {
          locale: '"><script>',
        });

        expect(bundle).toBeNull();
        expect(error?.category).toBe(ErrorCategory.Validation);
        expect(error?.message).toBe('Invalid locale: "><script>');
        expect(readPluginIndexHtml).not.toHaveBeenCalled();
      });
    });

    it('validates the theme before plugin verification', async () => {
      const errorManager = new FakeErrorManager();
      const engine = new WebVisualizationEngine({
        framework: makeFramework({ errorManager }),
        // No plugin named 'unknown-plugin' is registered.
        pluginManager: makePluginManager([{ metadata: { id: 'schema', name: 'Schema' } }]) as never,
        pluginAssetReader: makeAssetReader(),
      });

      // Both the theme and the plugin are invalid; the theme error must win,
      // proving theme validation runs first (an unknown plugin would otherwise
      // surface a Configuration error).
      const { bundle, error } = await engine.visualizeMetadata('unknown-plugin', {
        theme: 'foo',
      } as never);

      expect(bundle).toBeNull();
      expect(error?.category).toBe(ErrorCategory.Validation);
      expect(error?.message).toBe('Invalid theme: foo');
    });

    it('appends the web-only scrollbar override after the platform CSS', async () => {
      // index.html must carry a @dist/ link so inlinePlatformCss injects the
      // platform <style> — that inlined block is where the override rides along.
      const errorManager = new FakeErrorManager();
      const engine = new WebVisualizationEngine({
        framework: makeFramework({ errorManager }),
        pluginManager: makePluginManager([{ metadata: { id: 'schema', name: 'Schema' } }]) as never,
        pluginAssetReader: makeAssetReader({
          readPluginIndexHtml: jest
            .fn()
            .mockResolvedValue(
              '<html><head><link rel="stylesheet" href="@dist/design-system/platform.css"></head><body></body></html>'
            ),
          readDesignSystemCss: jest.fn().mockResolvedValue('/* platform css */'),
        } as Partial<BundledPluginAssetReader>),
      });

      const { bundle, error } = await engine.visualizeMetadata('schema');

      expect(error).toBeNull();
      // The original (VS Code) platform CSS is still present...
      expect(bundle?.body).toContain('/* platform css */');
      // ...followed by the web override that makes the scrollbar auto-hiding.
      expect(bundle?.body).toContain('Web-only platform scrollbar override');
      expect(bundle?.body).toContain('scrollbar-color: transparent transparent');
      // Order matters: the override must come AFTER the platform CSS so it wins.
      const body = bundle?.body ?? '';
      expect(body.indexOf('/* platform css */')).toBeLessThan(
        body.indexOf('Web-only platform scrollbar override')
      );
    });

    it('wraps asset-read failures as Runtime errors with stack and context', async () => {
      const errorManager = new FakeErrorManager();
      const engine = new WebVisualizationEngine({
        framework: makeFramework({ errorManager }),
        pluginManager: makePluginManager([{ metadata: { id: 'schema', name: 'Schema' } }]) as never,
        pluginAssetReader: makeAssetReader({
          readPluginIndexHtml: jest.fn().mockRejectedValue(new Error('boom')),
        } as Partial<BundledPluginAssetReader>),
      });

      const { bundle, error } = await engine.visualizeMetadata('schema');

      expect(bundle).toBeNull();
      expect(error?.category).toBe(ErrorCategory.Runtime);
      expect(error?.message).toBe('boom');
      // A default (no-theme) read records theme: 'default' so it is
      // distinguishable from a themed-read failure by context alone.
      expect(error?.context).toEqual({ pluginId: 'schema', theme: 'default' });
      expect(error?.stackTrace).toBeDefined();
    });

    it('records the requested theme in the error context on a themed-read failure', async () => {
      const errorManager = new FakeErrorManager();
      const engine = new WebVisualizationEngine({
        framework: makeFramework({ errorManager }),
        pluginManager: makePluginManager([{ metadata: { id: 'schema', name: 'Schema' } }]) as never,
        pluginAssetReader: makeAssetReader({
          readPluginIndexHtml: jest.fn().mockRejectedValue(new Error('boom')),
        } as Partial<BundledPluginAssetReader>),
      });

      const { error } = await engine.visualizeMetadata('schema', { theme: 'light' });

      expect(error?.category).toBe(ErrorCategory.Runtime);
      expect(error?.context).toEqual({ pluginId: 'schema', theme: 'light' });
    });

    it('throws after dispose', async () => {
      const errorManager = new FakeErrorManager();
      const engine = new WebVisualizationEngine({
        framework: makeFramework({ errorManager }),
        pluginManager: makePluginManager([]) as never,
        pluginAssetReader: makeAssetReader(),
      });

      engine.dispose();
      await expect(engine.visualizeMetadata('schema')).rejects.toThrow(/disposed/i);
    });
  });

  describe('getParsedMetadata', () => {
    it('returns Validation error for empty path', async () => {
      const errorManager = new FakeErrorManager();
      const engine = new WebVisualizationEngine({
        framework: makeFramework({ errorManager }),
        pluginManager: makePluginManager([]) as never,
        pluginAssetReader: makeAssetReader(),
      });

      const outcome = await engine.getParsedMetadata('');

      expect(outcome.result).toBeNull();
      expect(outcome.error?.category).toBe(ErrorCategory.Validation);
    });

    it('returns the framework result on success and unsubscribes the listener', async () => {
      const errorManager = new FakeErrorManager();
      const visualize = jest.fn().mockResolvedValue({
        plugin: { metadata: { id: 'schema', name: 'Schema' } },
        data: { foo: 'bar' },
        source: { kind: 'file', filePath: '/abs/Account.object' },
        rendered: { html: '<html></html>' },
      });
      const engine = new WebVisualizationEngine({
        framework: makeFramework({ errorManager, visualize }),
        pluginManager: makePluginManager([]) as never,
        pluginAssetReader: makeAssetReader(),
      });

      const outcome = await engine.getParsedMetadata('/abs/Account.object');

      expect(outcome.error).toBeNull();
      expect(outcome.result?.data).toEqual({ foo: 'bar' });
      // Listener registered + unsubscribed cleanly
      expect(errorManager.listenerCount()).toBe(0);
    });

    it('captures the framework error when visualize() returns null', async () => {
      const errorManager = new FakeErrorManager();
      const visualize = jest
        .fn()
        .mockImplementation(async (_path: string, invocationId?: string) => {
          errorManager.reportError(
            { message: 'parse failed', category: ErrorCategory.Parsing },
            invocationId
          );
          return null;
        });
      const engine = new WebVisualizationEngine({
        framework: makeFramework({ errorManager, visualize }),
        pluginManager: makePluginManager([]) as never,
        pluginAssetReader: makeAssetReader(),
      });

      const outcome = await engine.getParsedMetadata('/abs/broken.flexipage');

      expect(outcome.result).toBeNull();
      expect(outcome.error?.message).toBe('parse failed');
      expect(outcome.error?.category).toBe(ErrorCategory.Parsing);
    });

    it('isolates concurrent invocations via invocationId filtering', async () => {
      const errorManager = new FakeErrorManager();
      // The framework reports an error tagged with the invocation ID it was called with.
      const visualize = jest
        .fn()
        .mockImplementation(async (path: string, invocationId?: string) => {
          // Simulate async work so both invocations interleave
          await new Promise((r) => setImmediate(r));
          errorManager.reportError(
            { message: `error for ${path}`, category: ErrorCategory.Parsing },
            invocationId
          );
          return null;
        });

      const engine = new WebVisualizationEngine({
        framework: makeFramework({ errorManager, visualize }),
        pluginManager: makePluginManager([]) as never,
        pluginAssetReader: makeAssetReader(),
      });

      const [a, b] = await Promise.all([
        engine.getParsedMetadata('/files/A.flexipage'),
        engine.getParsedMetadata('/files/B.flexipage'),
      ]);

      expect(a.error?.message).toBe('error for /files/A.flexipage');
      expect(b.error?.message).toBe('error for /files/B.flexipage');
      // Both listeners removed after their respective calls returned
      expect(errorManager.listenerCount()).toBe(0);
    });

    it('unsubscribes the listener even if the framework throws', async () => {
      const errorManager = new FakeErrorManager();
      const visualize = jest.fn().mockRejectedValue(new Error('exploded'));
      const engine = new WebVisualizationEngine({
        framework: makeFramework({ errorManager, visualize }),
        pluginManager: makePluginManager([]) as never,
        pluginAssetReader: makeAssetReader(),
      });

      await expect(engine.getParsedMetadata('/abs/x.flexipage')).rejects.toThrow('exploded');
      expect(errorManager.listenerCount()).toBe(0);
    });
  });

  describe('getUpdatedParsedMetadata', () => {
    it('returns null update message when parsing failed', async () => {
      const errorManager = new FakeErrorManager();
      const visualize = jest.fn().mockImplementation(async (_p: string, id?: string) => {
        errorManager.reportError({ message: 'bad', category: ErrorCategory.Parsing }, id);
        return null;
      });
      const engine = new WebVisualizationEngine({
        framework: makeFramework({ errorManager, visualize }),
        pluginManager: makePluginManager([]) as never,
        pluginAssetReader: makeAssetReader(),
      });

      const out = await engine.getUpdatedParsedMetadata('/x.flexipage');

      expect(out.pluginDataUpdateMessage).toBeNull();
      expect(out.error?.message).toBe('bad');
    });

    it('builds a PLUGIN_DATA_UPDATE message with filename and monotonic fileId', async () => {
      const errorManager = new FakeErrorManager();
      const filePath = '/some/dir/Home.flexipage';
      const visualize = jest.fn().mockResolvedValue({
        plugin: { metadata: { id: 'flexipage', name: 'Flexipage' } },
        data: { regions: [] },
        source: { kind: 'file', filePath },
        rendered: { html: '' },
      });

      const engine = new WebVisualizationEngine({
        framework: makeFramework({ errorManager, visualize }),
        pluginManager: makePluginManager([]) as never,
        pluginAssetReader: makeAssetReader(),
      });

      const { error, pluginDataUpdateMessage } = await engine.getUpdatedParsedMetadata(filePath);

      expect(error).toBeNull();
      expect(pluginDataUpdateMessage).not.toBeNull();
      expect(pluginDataUpdateMessage?.type).toBe(WebviewMessageType.PLUGIN_DATA_UPDATE);
      expect(pluginDataUpdateMessage?.payload.context).toEqual({
        kind: 'file',
        filePath,
        fileName: 'Home.flexipage',
      });
      expect(pluginDataUpdateMessage?.payload.data).toEqual({ regions: [] });

      // fileId is `<filePath>@<seq>`, starts at 1
      expect(pluginDataUpdateMessage?.payload.fileId).toBe(`${filePath}@1`);
    });

    it('forwards selectableNodes on the update payload (vibe-edit survives file-watch updates)', async () => {
      // Regression: the live-update path used to drop selectableNodes, so a host
      // driving getUpdatedParsedMetadata saw vibe-edit ON at first render then the
      // selection UI vanished on the next file change (isVibeEditAvailable([]) === false).
      const errorManager = new FakeErrorManager();
      const filePath = '/some/dir/Home.flexipage';
      const selectableNodes = [
        { id: 'region-1', type: 'region', apiName: 'Header' },
        { id: 'field-1', type: 'field', apiName: 'Name', parentId: 'region-1' },
      ];
      const visualize = jest.fn().mockResolvedValue({
        plugin: { metadata: { id: 'flexipage', name: 'Flexipage' } },
        data: { regions: [] },
        source: { kind: 'file', filePath },
        rendered: { html: '' },
        selectableNodes,
      });

      const engine = new WebVisualizationEngine({
        framework: makeFramework({ errorManager, visualize }),
        pluginManager: makePluginManager([]) as never,
        pluginAssetReader: makeAssetReader(),
      });

      const { pluginDataUpdateMessage } = await engine.getUpdatedParsedMetadata(filePath);

      expect(pluginDataUpdateMessage?.payload.selectableNodes).toEqual(selectableNodes);
    });

    it('leaves selectableNodes undefined for plugins that do not opt into SelectionGraph', async () => {
      const errorManager = new FakeErrorManager();
      const filePath = '/some/dir/Home.flexipage';
      const visualize = jest.fn().mockResolvedValue({
        plugin: { metadata: { id: 'flexipage', name: 'Flexipage' } },
        data: { regions: [] },
        source: { kind: 'file', filePath },
        rendered: { html: '' },
        // no selectableNodes emitted
      });

      const engine = new WebVisualizationEngine({
        framework: makeFramework({ errorManager, visualize }),
        pluginManager: makePluginManager([]) as never,
        pluginAssetReader: makeAssetReader(),
      });

      const { pluginDataUpdateMessage } = await engine.getUpdatedParsedMetadata(filePath);

      expect(pluginDataUpdateMessage?.payload.selectableNodes).toBeUndefined();
    });

    it('produces strictly increasing fileIds per file across concurrent calls', async () => {
      const errorManager = new FakeErrorManager();
      const filePath = '/some/dir/Home.flexipage';
      const visualize = jest.fn().mockResolvedValue({
        plugin: { metadata: { id: 'flexipage', name: 'Flexipage' } },
        data: { regions: [] },
        source: { kind: 'file', filePath },
        rendered: { html: '' },
      });

      const engine = new WebVisualizationEngine({
        framework: makeFramework({ errorManager, visualize }),
        pluginManager: makePluginManager([]) as never,
        pluginAssetReader: makeAssetReader(),
      });

      const results = await Promise.all([
        engine.getUpdatedParsedMetadata(filePath),
        engine.getUpdatedParsedMetadata(filePath),
        engine.getUpdatedParsedMetadata(filePath),
      ]);

      const ids = results.map((r) => r.pluginDataUpdateMessage!.payload.fileId);
      expect(new Set(ids).size).toBe(3);
      expect(ids).toEqual([`${filePath}@1`, `${filePath}@2`, `${filePath}@3`]);
    });

    it('uses the full path as fileName when path has no separators', async () => {
      const errorManager = new FakeErrorManager();
      const visualize = jest.fn().mockResolvedValue({
        plugin: { metadata: { id: 'flexipage', name: 'Flexipage' } },
        data: {},
        source: { kind: 'file', filePath: 'BareFile.flexipage' },
        rendered: { html: '' },
      });

      const engine = new WebVisualizationEngine({
        framework: makeFramework({ errorManager, visualize }),
        pluginManager: makePluginManager([]) as never,
        pluginAssetReader: makeAssetReader(),
      });

      const { pluginDataUpdateMessage } =
        await engine.getUpdatedParsedMetadata('BareFile.flexipage');

      expect(pluginDataUpdateMessage?.payload.context).toEqual({
        kind: 'file',
        filePath: 'BareFile.flexipage',
        fileName: 'BareFile.flexipage',
      });
    });
  });

  describe('getPlugin', () => {
    it('returns plugin info when a plugin matches', async () => {
      const errorManager = new FakeErrorManager();
      const pluginManager = makePluginManager([
        {
          metadata: {
            id: 'flexipage',
            name: 'Flexipage',
            filePatterns: ['*.flexipage', '*.flexipage-meta.xml'],
            priority: 1,
          },
        },
      ]);
      const engine = new WebVisualizationEngine({
        framework: makeFramework({ errorManager }),
        pluginManager: pluginManager as never,
        pluginAssetReader: makeAssetReader(),
      });

      const info = engine.getPlugin('Account.flexipage');

      expect(info).toEqual({
        id: 'flexipage',
        displayName: 'Flexipage',
        filePatterns: ['*.flexipage', '*.flexipage-meta.xml'],
        priority: 1,
      });
    });

    it('returns null when no plugin matches', async () => {
      const errorManager = new FakeErrorManager();
      const engine = new WebVisualizationEngine({
        framework: makeFramework({ errorManager }),
        pluginManager: makePluginManager([]) as never,
        pluginAssetReader: makeAssetReader(),
      });

      expect(engine.getPlugin('something.unknown')).toBeNull();
    });

    it('defaults filePatterns to an empty array when undefined', async () => {
      const errorManager = new FakeErrorManager();
      const pluginManager = {
        findVisualizerPluginForFile: jest.fn().mockReturnValue({
          metadata: { id: 'minimal', name: 'Minimal' },
        }),
        getAllVisualizerPlugins: jest.fn().mockReturnValue([]),
      };
      const engine = new WebVisualizationEngine({
        framework: makeFramework({ errorManager }),
        pluginManager: pluginManager as never,
        pluginAssetReader: makeAssetReader(),
      });

      const info = engine.getPlugin('any');

      expect(info?.filePatterns).toEqual([]);
      expect(info?.priority).toBeUndefined();
    });
  });

  describe('getAllVisualizablePlugins', () => {
    it('lists every registered plugin as PluginInfo', () => {
      const engine = new WebVisualizationEngine({
        framework: makeFramework({ errorManager: new FakeErrorManager() }),
        pluginManager: makePluginManager([
          { metadata: { id: 'a', name: 'A', filePatterns: ['*.a'], priority: 2 } },
          { metadata: { id: 'b', name: 'B' } },
        ]) as never,
        pluginAssetReader: makeAssetReader(),
      });

      expect(engine.getAllVisualizablePlugins()).toEqual([
        { id: 'a', displayName: 'A', filePatterns: ['*.a'], priority: 2 },
        { id: 'b', displayName: 'B', filePatterns: [], priority: undefined },
      ]);
    });

    it('throws after dispose', () => {
      const engine = new WebVisualizationEngine({
        framework: makeFramework({ errorManager: new FakeErrorManager() }),
        pluginManager: makePluginManager([]) as never,
        pluginAssetReader: makeAssetReader(),
      });
      engine.dispose();

      expect(() => engine.getAllVisualizablePlugins()).toThrow(/disposed/i);
    });

    it('throws when the plugin manager is missing', () => {
      const engine = new WebVisualizationEngine({
        framework: makeFramework({ errorManager: new FakeErrorManager() }),
        pluginManager: undefined as never,
        pluginAssetReader: makeAssetReader(),
      });

      expect(() => engine.getAllVisualizablePlugins()).toThrow(/no plugin manager/i);
    });
  });

  describe('dispose', () => {
    it('delegates to framework.dispose() once', async () => {
      const errorManager = new FakeErrorManager();
      const disposeSpy = jest.fn();
      const engine = new WebVisualizationEngine({
        framework: makeFramework({ errorManager, disposeSpy }),
        pluginManager: makePluginManager([]) as never,
        pluginAssetReader: makeAssetReader(),
      });

      engine.dispose();
      engine.dispose();
      engine.dispose();

      expect(disposeSpy).toHaveBeenCalledTimes(1);
    });

    it('blocks getParsedMetadata after dispose', async () => {
      const errorManager = new FakeErrorManager();
      const engine = new WebVisualizationEngine({
        framework: makeFramework({ errorManager }),
        pluginManager: makePluginManager([]) as never,
        pluginAssetReader: makeAssetReader(),
      });
      engine.dispose();

      await expect(engine.getParsedMetadata('/x')).rejects.toThrow(/disposed/i);
    });

    it('blocks getUpdatedParsedMetadata after dispose', async () => {
      const errorManager = new FakeErrorManager();
      const engine = new WebVisualizationEngine({
        framework: makeFramework({ errorManager }),
        pluginManager: makePluginManager([]) as never,
        pluginAssetReader: makeAssetReader(),
      });
      engine.dispose();

      await expect(engine.getUpdatedParsedMetadata('/x')).rejects.toThrow(/disposed/i);
    });
  });
});
