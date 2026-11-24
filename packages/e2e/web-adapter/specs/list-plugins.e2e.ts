/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

/**
 * E2E BASELINE (PRs touching this get the `e2e:tests-changed` label) — plugin listing.
 *
 * The host flow, with the real built package, the real bundled root (`dist/`,
 * resolved from `import.meta.url`) and the real installed plugins. The listing
 * runs host-side (Node), as in production. Then a listed id is loaded:
 *   - getAllVisualizablePlugins(engine) and getAllVisualizablePlugins({ fileSystem })
 *     both list the five file plugins, each with a name and file patterns, and the
 *     same ids as each other;
 *   - the `schema` id taken from each list builds a bundle that boots in a real
 *     iframe and draws a fixture label;
 *   - a missing argument or a missing `opts.fileSystem` throws synchronously
 *     (no browser).
 */
import { getAllVisualizablePlugins } from '@salesforce/metadata-visualizer-web';
import type { PluginInfo, WebVisualizationEngine } from '@salesforce/metadata-visualizer-web';
import { FIXTURE_ROOT, PLUGIN_CASES, SCHEMA, fixturePath } from '../../shared/plugin-cases.js';
import { drawn, webPluginFrame } from '../../shared/selectors.js';
import { parsedResponse } from '../helpers/engine-harness.js';
import { test, expect } from '../helpers/engine-test.js';
import { NodeFileSystem } from '../helpers/node-file-system.js';

const ids = (plugins: PluginInfo[]) => plugins.map((p) => p.id).sort();

test.describe('getAllVisualizablePlugins', () => {
  const forms = {
    engine: async (engine: WebVisualizationEngine) => getAllVisualizablePlugins(engine),
    opts: async () => getAllVisualizablePlugins({ fileSystem: new NodeFileSystem(FIXTURE_ROOT) }),
  };

  for (const [form, list] of Object.entries(forms)) {
    test(`${form} form: lists the file plugins and a listed id loads in the iframe`, async ({
      page,
      engine,
      serve,
    }) => {
      const plugins = await list(engine);
      expect(ids(plugins)).toEqual(expect.arrayContaining(PLUGIN_CASES.map((c) => c.id)));
      for (const plugin of plugins) {
        expect(plugin.displayName).toBeTruthy();
        expect(plugin.filePatterns.length).toBeGreaterThan(0);
      }
      // Same ids whichever form the host uses.
      expect(ids(plugins)).toEqual(ids(getAllVisualizablePlugins(engine)));

      // The host picks a listed id and loads its bundle.
      const listed = plugins.find((p) => p.id === SCHEMA.id);
      expect(listed).toBeDefined();
      const { bundle, error } = await engine.visualizeMetadata(listed!.id);
      expect(error).toBeNull();
      const harness = await serve({
        bundleHtml: bundle!.body,
        data: await parsedResponse(engine, fixturePath(SCHEMA.file)),
      });
      await page.goto(harness.url);
      await expect(drawn(webPluginFrame(page), SCHEMA.text)).toBeVisible({ timeout: 10000 });
    });
  }

  test('a missing argument or a missing fileSystem throws synchronously', () => {
    expect(() => getAllVisualizablePlugins(undefined as never)).toThrow(/engine or web adapter/);
    expect(() => getAllVisualizablePlugins({} as never)).toThrow(/fileSystem is required/);
  });
});
