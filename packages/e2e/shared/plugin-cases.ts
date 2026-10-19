/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

/**
 * E2E BASELINE (PRs touching this get the `e2e:tests-changed` label) — what both lanes (web, vscode) render.
 *
 * One entry per file-based plugin: its id, the fixture file inside the shared
 * sfdx workspace (`../test-data/metadata`), and a label the view draws from it.
 * Both lanes loop over `PLUGIN_CASES`, so a plugin added here is covered twice.
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));

/** Absolute path to the committed fixture sfdx workspace. */
export const FIXTURE_ROOT = path.resolve(HERE, '../test-data/metadata');

/** Where the fixture metadata lives, relative to the workspace root. */
export const DEFAULT_DIR = 'force-app/main/default';

export interface PluginCase {
  /** Plugin id, as `getPlugin()` and the registry know it. */
  readonly id: string;
  /** Fixture file, relative to the workspace root. */
  readonly file: string;
  /** A label the plugin's view draws from the file (exact text). */
  readonly text: string;
}

export const PLUGIN_CASES: readonly PluginCase[] = [
  {
    id: 'schema',
    file: `${DEFAULT_DIR}/objects/SchemaTestA__c/SchemaTestA__c.object-meta.xml`,
    text: 'SchemaTestA__c',
  },
  {
    id: 'flow',
    file: `${DEFAULT_DIR}/flows/Route_Support_Case.flow-meta.xml`,
    text: 'Route Support Case',
  },
  { id: 'agent', file: `${DEFAULT_DIR}/aiAgents/Support_Bot.agent`, text: 'Support Bot' },
  {
    id: 'permissionset',
    file: `${DEFAULT_DIR}/permissionsets/Sales_Manager.permissionset-meta.xml`,
    text: 'Grants for the sales manager role',
  },
  {
    id: 'flexipage',
    file: `${DEFAULT_DIR}/flexipages/Account_Record_Page.flexipage-meta.xml`,
    text: 'Account Record Page',
  },
];

/** The case for a plugin id. Throws on an unknown id, so a renamed plugin fails loudly. */
export const pluginCase = (id: string): PluginCase => {
  const found = PLUGIN_CASES.find((c) => c.id === id);
  if (!found) {
    throw new Error(`No plugin case "${id}"`);
  }
  return found;
};

/** The schema representative the vscode specs drive. */
export const SCHEMA = pluginCase('schema');

/** Fixture files the specs name directly, relative to the workspace root. */
export const FILES = {
  /** The schema representative: links to B, so A's view also draws B. */
  schemaA: SCHEMA.file,
  /** Not linked to A: an update to C visibly changes what A's view draws. */
  schemaC: `${DEFAULT_DIR}/objects/SchemaTestC__c/SchemaTestC__c.object-meta.xml`,
  /** Broken on purpose (unclosed tag): drives the parse-error path. */
  malformedFlexipage: `${DEFAULT_DIR}/flexipages/Malformed.flexipage-meta.xml`,
} as const;

/** Absolute path of a workspace-relative fixture file. */
export const fixturePath = (relative: string): string => path.join(FIXTURE_ROOT, relative);
