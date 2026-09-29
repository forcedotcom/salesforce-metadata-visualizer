/**
 * labels.mjs — Central definition of all repository PR labels.
 *
 * Single source of truth. Each entry defines a label's name, color, and
 * description. An optional `paths` array of glob patterns makes the label
 * auto-applied to a PR when it touches a matching file (and removed when it
 * no longer does). Labels without `paths` are managed manually — they are
 * only defined here so colors/descriptions stay consistent.
 *
 * Consumed by .github/scripts/label-pr.mjs.
 */

export const labels = [
  {
    name: 'core contract changed',
    color: 'd73a4a',
    description: 'Touches packages/core-sdk (shared contracts, types, utilities)',
    paths: ['packages/core-sdk/**'],
  },
];
