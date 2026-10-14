/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

/**
 * E2E BASELINE (PRs touching this get the `e2e:tests-changed` label) — activation.
 */
import { CORE_EXTENSION_ID } from '../helpers/provision.js';
import { VISUALIZER_EXTENSION_ID } from '../helpers/launch.js';
import { expect, test } from '../helpers/vscode-test.js';

test('the visualizer and the core extension are active in the fixture workspace', async ({
  probe,
}) => {
  const state = await probe.snapshot([VISUALIZER_EXTENSION_ID, CORE_EXTENSION_ID]);
  expect(state.extensions).toEqual({
    [VISUALIZER_EXTENSION_ID]: { installed: true, active: true },
    [CORE_EXTENSION_ID]: { installed: true, active: true },
  });
});
