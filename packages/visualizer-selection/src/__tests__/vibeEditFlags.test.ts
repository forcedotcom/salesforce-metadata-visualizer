/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import {
  resolveVibeEditFlags,
  DEFAULT_VIBE_EDIT_FLAGS,
} from '../selection/zeroCode/vibeEditFlags.js';

describe('resolveVibeEditFlags', () => {
  const savedEnv = { ...process.env };

  afterEach(() => {
    // Restore env after each case so env-driven tests don't leak.
    process.env = { ...savedEnv };
  });

  it('returns safe defaults with no overrides and no env', () => {
    delete process.env.VIBE_EDIT_AUTO_DISCOVERY;
    delete process.env.VIBE_EDIT_DEBUG_TRACE;
    delete process.env.VIBE_EDIT_COLLISION_TOLERANCE;
    expect(resolveVibeEditFlags()).toEqual(DEFAULT_VIBE_EDIT_FLAGS);
  });

  it('auto-discovery is on by default', () => {
    expect(DEFAULT_VIBE_EDIT_FLAGS.autoDiscoveryEnabled).toBe(true);
  });

  it('explicit overrides win over everything', () => {
    process.env.VIBE_EDIT_AUTO_DISCOVERY = 'true';
    const flags = resolveVibeEditFlags({ autoDiscoveryEnabled: false });
    expect(flags.autoDiscoveryEnabled).toBe(false);
  });

  it('reads env when no override is given', () => {
    process.env.VIBE_EDIT_AUTO_DISCOVERY = 'false';
    expect(resolveVibeEditFlags().autoDiscoveryEnabled).toBe(false);
  });

  it('treats "1" as true for boolean env vars', () => {
    process.env.VIBE_EDIT_DEBUG_TRACE = '1';
    expect(resolveVibeEditFlags().debugTrace).toBe(true);
  });

  it('honors collisionTolerance=error from env', () => {
    process.env.VIBE_EDIT_COLLISION_TOLERANCE = 'error';
    expect(resolveVibeEditFlags().collisionTolerance).toBe('error');
  });

  it('override collisionTolerance beats env', () => {
    process.env.VIBE_EDIT_COLLISION_TOLERANCE = 'error';
    expect(resolveVibeEditFlags({ collisionTolerance: 'warn' }).collisionTolerance).toBe('warn');
  });
});
