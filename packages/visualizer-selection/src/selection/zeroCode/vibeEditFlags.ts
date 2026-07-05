/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

/**
 * Zero-code selection — feature flags.
 *
 * Gates the zero-code auto-discovery path so it can roll out behind a switch and
 * fall back to the descriptor / manual-mapper paths. Flags resolve from an
 * injectable source (defaults to a process-env read where available) so the
 * plugin-side bundle — which may run in an iframe with no `process` — degrades
 * gracefully to defaults instead of throwing.
 *
 * Precedence at call sites (see useVibeEdit): an explicit `spec.auto` /
 * `spec.descriptors` / `spec.map` on the hook always wins over the global flag;
 * the flag only decides the DEFAULT behavior when the plugin expresses no
 * preference.
 */

/** The resolved flag set the zero-code engine reads. */
export interface VibeEditFlags {
  /**
   * When true, a plugin that supplies neither `map` nor `descriptors` gets the
   * zero-code auto-discovery path by default. When false, such a plugin gets
   * nothing (must opt in explicitly). Default: true.
   */
  autoDiscoveryEnabled: boolean;
  /**
   * When true, the context-inference engine records a per-item trace retrievable
   * for debugging. Adds minor overhead; off by default.
   */
  debugTrace: boolean;
  /**
   * How to treat (type,id) collisions: 'warn' logs and applies first-wins;
   * 'error' additionally surfaces the collision in ScanResult.warnings prefixed
   * so a caller can escalate. First-wins is applied either way (never throws).
   */
  collisionTolerance: 'warn' | 'error';
}

/** Safe defaults used when no override and no readable env is present. */
export const DEFAULT_VIBE_EDIT_FLAGS: VibeEditFlags = {
  autoDiscoveryEnabled: true,
  debugTrace: false,
  collisionTolerance: 'warn',
};

/**
 * Read a boolean-ish env var without assuming `process` exists (iframe-safe).
 * Returns undefined when the var is unset or the environment has no `process`.
 */
function readEnvBool(name: string): boolean | undefined {
  // `process` may be entirely absent in a browser/iframe bundle.
  const env = typeof process !== 'undefined' && process && process.env ? process.env : undefined;
  if (!env) {
    return undefined;
  }
  const raw = env[name];
  if (raw === undefined) {
    return undefined;
  }
  return raw === 'true' || raw === '1';
}

/**
 * Resolve the effective flags. An explicit `overrides` object (e.g. threaded
 * from plugin settings by the host) takes precedence over env, which takes
 * precedence over {@link DEFAULT_VIBE_EDIT_FLAGS}. Pure and side-effect-free.
 */
export function resolveVibeEditFlags(overrides?: Partial<VibeEditFlags>): VibeEditFlags {
  const envAuto = readEnvBool('VIBE_EDIT_AUTO_DISCOVERY');
  const envDebug = readEnvBool('VIBE_EDIT_DEBUG_TRACE');
  const envCollision =
    typeof process !== 'undefined' && process?.env?.VIBE_EDIT_COLLISION_TOLERANCE === 'error'
      ? 'error'
      : undefined;

  return {
    autoDiscoveryEnabled:
      overrides?.autoDiscoveryEnabled ?? envAuto ?? DEFAULT_VIBE_EDIT_FLAGS.autoDiscoveryEnabled,
    debugTrace: overrides?.debugTrace ?? envDebug ?? DEFAULT_VIBE_EDIT_FLAGS.debugTrace,
    collisionTolerance:
      overrides?.collisionTolerance ?? envCollision ?? DEFAULT_VIBE_EDIT_FLAGS.collisionTolerance,
  };
}
