/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import { resolvePluginSettings } from '../resolvePluginSettings';

describe('resolvePluginSettings', () => {
  const displayNameToId = new Map([['Flow', 'flow']]);

  it('defaults the payload plugin allowlist to empty', () => {
    expect(resolvePluginSettings({ Flow: true }, {}, displayNameToId)).toEqual({
      flow: true,
      payloadPlugins: [],
    });
  });

  it('uses payloadPlugins as the single normalized payload gate and drops the legacy flag', () => {
    expect(
      resolvePluginSettings(
        { Flow: true },
        { flowintent: true, payloadPlugins: [' flowintent ', 42, '', '*'] },
        displayNameToId
      )
    ).toEqual({
      flow: true,
      payloadPlugins: ['flowintent', '*'],
    });
  });

  it('ignores stale Enabled Plugins values for Flow Intent', () => {
    expect(
      resolvePluginSettings(
        { 'Flow Intent (Pilot)': true, 'Payload Two': true },
        {},
        displayNameToId
      )
    ).toEqual({ payloadPlugins: [] });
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
      payloadPlugins: [],
    });
  });
});
