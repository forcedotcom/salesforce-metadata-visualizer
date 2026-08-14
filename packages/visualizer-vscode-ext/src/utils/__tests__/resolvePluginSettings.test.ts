/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import { resolvePluginSettings } from '../resolvePluginSettings';

describe('resolvePluginSettings', () => {
  const displayNameToId = new Map([
    ['Flow', 'flow'],
    ['Flow Intent (Pilot)', 'flowintent'],
  ]);

  it('disables Flow Intent when the hidden advanced flag is absent', () => {
    expect(resolvePluginSettings({ Flow: true }, {}, displayNameToId)).toEqual({
      flow: true,
      flowintent: false,
    });
  });

  it('enables Flow Intent only when the hidden advanced flag is exactly true', () => {
    expect(resolvePluginSettings({ Flow: true }, { flowintent: true }, displayNameToId)).toEqual({
      flow: true,
      flowintent: true,
    });

    expect(resolvePluginSettings({ Flow: true }, { flowintent: 'true' }, displayNameToId)).toEqual({
      flow: true,
      flowintent: false,
    });
  });

  it('ignores stale Enabled Plugins values for Flow Intent', () => {
    expect(resolvePluginSettings({ 'Flow Intent (Pilot)': true }, {}, displayNameToId)).toEqual({
      flowintent: false,
    });
  });

  it('preserves other advanced settings and lets Enabled Plugins override them', () => {
    expect(
      resolvePluginSettings(
        { Flow: false },
        { enableDebugLogging: true, flow: true },
        displayNameToId
      )
    ).toEqual({
      enableDebugLogging: true,
      flow: false,
      flowintent: false,
    });
  });
});
