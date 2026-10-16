/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

/**
 * E2E BASELINE (PRs touching this get the `e2e:tests-changed` label) — starts VS Code under Playwright.
 *
 * Playwright's `_electron` launches the real VS Code binary. Each session gets
 * its own throwaway user-data dir, a copy of the fixture workspace, and the
 * probe extension. The extension under test loads from source
 * (`--extensionDevelopmentPath`) or, when provisioned with a VSIX, from the
 * extensions dir.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { _electron as electron, type ElectronApplication, type Page } from '@playwright/test';
import { FIXTURE_ROOT } from '../../shared/plugin-cases.js';
import { EXTENSION_PATH, PROBE_EXTENSION_PATH } from './paths.js';
import { Probe } from './probe.js';
import { CORE_EXTENSION_ID, vscodeEnv, type Provision } from './provision.js';

export const VISUALIZER_EXTENSION_ID = 'salesforce.salesforcedx-metadata-visualizer-vscode';

/** `vscode.ColorThemeKind` of the baseline theme below (2 is dark). Every test starts in it. */
export const BASELINE_THEME_KIND = 2;

/**
 * User settings every session starts with. They keep the workbench quiet
 * (no welcome page, trust prompt, telemetry or update checks) and turn every
 * plugin on, because flexipage is off by default.
 */
const BASELINE_SETTINGS = {
  'workbench.startupEditor': 'none',
  'workbench.tips.enabled': false,
  'workbench.enableExperiments': false,
  'workbench.colorTheme': 'Default Dark Modern',
  'security.workspace.trust.enabled': false,
  'telemetry.telemetryLevel': 'off',
  'update.mode': 'none',
  'extensions.autoUpdate': false,
  'extensions.autoCheckUpdates': false,
  'extensions.ignoreRecommendations': true,
  'window.titleBarStyle': 'custom',
  // Modal dialogs are native on macOS, which Playwright cannot see. Draw them in the page everywhere.
  'window.dialogStyle': 'custom',
  'window.restoreWindows': 'none',
  'chat.disableAIFeatures': true,
  'git.enabled': false,
  'editor.minimap.enabled': false,
  // No hovers: one left under the pointer covers the button the next click needs.
  'workbench.hover.delay': 3_600_000,
  'workbench.hover.reducedDelay': 3_600_000,
  'editor.hover.enabled': false,
  // Payload-only plugins (flowintent) are gated by this hidden allowlist, read at activation.
  'salesforce.metadataVisualizer.advanced': { payloadPlugins: ['flowintent'] },
  'salesforce.metadataVisualizer.enabledPlugins': {
    'Agent Script': true,
    'Data Model': true,
    'Flexipages (Beta)': true,
    Flow: true,
    'Permission Set': true,
  },
};

/**
 * macOS draws context menus natively (an NSMenu), so they are not in the DOM
 * and Playwright cannot click them. On macOS, hold the menu instead of showing
 * it: `pickContextMenuItem` (workbench.ts, which clears the held menu before each right-click) then picks the item by label from
 * the real menu VS Code built. Linux and Windows draw `.monaco-menu` in the DOM.
 */
const patchMenuPopup = (app: ElectronApplication): Promise<void> =>
  app.evaluate(({ Menu }) => {
    const held = globalThis as unknown as { __e2eMenu?: { menu: unknown; callback?: () => void } };
    Menu.prototype.popup = function (options?: { callback?: () => void }) {
      held.__e2eMenu = { menu: this, callback: options?.callback };
      return this;
    };
  });

// On a slow start (first launch of a fresh download) the main process can drop
// the evaluate ("Resulting promise was garbage collected"). Retry that once.
const holdNativeContextMenus = async (app: ElectronApplication): Promise<void> => {
  try {
    await patchMenuPopup(app);
  } catch (error) {
    if (!String(error).includes('garbage collected')) {
      throw error;
    }
    await patchMenuPopup(app);
  }
};

export interface Session {
  app: ElectronApplication;
  page: Page;
  probe: Probe;
  /** The throwaway copy of the fixture workspace VS Code has open. */
  workspaceDir: string;
  /** Close VS Code and delete the session dir. */
  dispose(): Promise<void>;
}

export const launchVSCode = async (provision: Provision): Promise<Session> => {
  // Short path under the OS tmp dir: unix sockets in the user-data dir have a ~100 char limit.
  const sessionDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mv-e2e-'));
  const workspaceDir = path.join(sessionDir, 'ws');
  const userDataDir = path.join(sessionDir, 'ud');
  const probeDir = path.join(sessionDir, 'probe');
  // The cached extensions dir is copied, so VS Code's own writes (state, .obsolete) never reach the cache.
  const extensionsDir = path.join(sessionDir, 'ext');
  const removeSessionDir = (): void => {
    if (!process.env.E2E_KEEP_SESSION) {
      // Retry: on Windows a dying helper can still hold files for a moment.
      // Never throw: a leftover dir must not hide the real failure or skip cleanup.
      try {
        fs.rmSync(sessionDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
      } catch (error) {
        console.warn(`[vscode-e2e] could not remove ${sessionDir}: ${String(error)}`);
      }
    }
  };
  try {
    fs.cpSync(provision.extensionsDir, extensionsDir, { recursive: true });
    fs.cpSync(FIXTURE_ROOT, workspaceDir, { recursive: true });
    fs.mkdirSync(path.join(userDataDir, 'User'), { recursive: true });
    fs.mkdirSync(probeDir, { recursive: true });
    fs.writeFileSync(
      path.join(userDataDir, 'User', 'settings.json'),
      JSON.stringify(BASELINE_SETTINGS, null, 2)
    );
  } catch (error) {
    removeSessionDir();
    throw error;
  }

  const sourceExtension = provision.vsix ? [] : [`--extensionDevelopmentPath=${EXTENSION_PATH}`];
  const app = await electron
    .launch({
      executablePath: provision.executablePath,
      args: [
        workspaceDir,
        ...sourceExtension,
        `--extensionDevelopmentPath=${PROBE_EXTENSION_PATH}`,
        `--user-data-dir=${userDataDir}`,
        `--extensions-dir=${extensionsDir}`,
        '--disable-workspace-trust',
        '--skip-welcome',
        '--skip-release-notes',
        '--disable-telemetry',
        '--disable-updates',
        '--new-window',
        ...(process.platform === 'linux' ? ['--disable-gpu', '--disable-dev-shm-usage'] : []),
      ],
      env: vscodeEnv({ E2E_PROBE_DIR: probeDir }),
      timeout: 120_000,
    })
    .catch((error: unknown) => {
      removeSessionDir();
      throw error;
    });

  const child = app.process();
  // Last resort if the worker dies before teardown (timeout kill, Ctrl-C): never leave a window behind.
  const onExit = (): void => {
    if (child.exitCode === null) {
      child.kill('SIGKILL');
    }
    removeSessionDir();
  };
  process.once('exit', onExit);

  const dispose = async (): Promise<void> => {
    process.off('exit', onExit);
    await Promise.race([
      app.close().catch(() => undefined),
      new Promise((resolve) => setTimeout(resolve, 15_000)),
    ]);
    if (child.exitCode === null) {
      child.kill('SIGKILL');
    }
    removeSessionDir();
  };

  try {
    if (process.platform === 'darwin') {
      await holdNativeContextMenus(app);
    }
    const page = await app.firstWindow();
    await page.waitForSelector('.monaco-workbench', { timeout: 90_000 });
    const probe = new Probe(probeDir);
    await probe.waitReady();
    // Both extensions activate on `workspaceContains:sfdx-project.json`. Wait for them, so no test races activation.
    const ids = [VISUALIZER_EXTENSION_ID, CORE_EXTENSION_ID];
    const deadline = Date.now() + 120_000;
    for (;;) {
      const state = await probe.snapshot(ids);
      if (ids.every((id) => state.extensions[id]?.active)) {
        break;
      }
      if (Date.now() > deadline) {
        throw new Error(`Extensions did not activate: ${JSON.stringify(state.extensions)}`);
      }
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
    return { app, page, probe, workspaceDir, dispose };
  } catch (error) {
    await dispose();
    throw error;
  }
};
