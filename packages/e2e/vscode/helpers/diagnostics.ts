/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

/**
 * E2E BASELINE (PRs touching this get the `e2e:tests-changed` label) — the trace and screenshot
 * a failed VS Code test leaves behind. No VS Code imports, so `__tests__/` can run it without a window.
 */
import type { TestInfo, Tracing } from '@playwright/test';

export interface DiagnosticsSource {
  tracing: Pick<Tracing, 'start' | 'stop'>;
  /** The window as it looks right now. */
  screenshot(): Promise<Buffer>;
}

export type DiagnosticsTestInfo = Pick<
  TestInfo,
  'status' | 'expectedStatus' | 'outputPath' | 'attach'
>;

/**
 * Trace one test from its body to the end of its teardown. The window is shot
 * after the body, before teardown changes it. On a failed body, or a teardown
 * that throws (a page error the gate caught, a leaked tab), the trace and the
 * shot are attached; on a pass both are dropped.
 *
 * `teardown` gets whether the body failed, so it can skip checks that only mean
 * something after a pass.
 */
export const withDiagnostics = async (
  source: DiagnosticsSource,
  testInfo: DiagnosticsTestInfo,
  body: () => Promise<void>,
  teardown: (bodyFailed: boolean) => Promise<void>
): Promise<void> => {
  await source.tracing.start({ screenshots: true, snapshots: true, sources: false });
  let shot: Buffer | undefined;
  let failed = false;
  try {
    await body();
    // A missing shot must not hide the test's own failure.
    shot = await source.screenshot().catch(() => undefined);
    const bodyFailed = testInfo.status !== testInfo.expectedStatus;
    failed = bodyFailed;
    await teardown(bodyFailed);
  } catch (error) {
    failed = true;
    throw error;
  } finally {
    await saveDiagnostics(source, testInfo, failed, shot);
  }
};

/** Never throws: an error here would replace the one that failed the test. */
const saveDiagnostics = async (
  source: DiagnosticsSource,
  testInfo: DiagnosticsTestInfo,
  failed: boolean,
  shot: Buffer | undefined
): Promise<void> => {
  try {
    if (!failed) {
      await source.tracing.stop();
      return;
    }
    const tracePath = testInfo.outputPath('trace.zip');
    await source.tracing.stop({ path: tracePath });
    await testInfo.attach('trace', { path: tracePath, contentType: 'application/zip' });
    if (shot) {
      await testInfo.attach('window', { body: shot, contentType: 'image/png' });
    }
  } catch (error) {
    console.warn(`[e2e] could not save diagnostics: ${String(error)}`);
  }
};
