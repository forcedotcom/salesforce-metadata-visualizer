/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

/**
 * The VS Code lane's error filter, run through the real gate with a fake page.
 * The shell race is dropped only when it comes from the shell; the same text from the plugin fails.
 */
import { EventEmitter } from 'node:events';
import { expect, test, type Page } from '@playwright/test';
import { createErrorGate } from '../../../shared/error-gate.js';
import { acceptWebviewError } from '../webview-errors.js';

const SHELL = 'vscode-webview://0a1b2c3d/index.html?id=0a1b2c3d&parentId=1&purpose=webviewView';
const PLUGIN = 'vscode-webview://0a1b2c3d/fake.html?id=0a1b2c3d';

/** A page error as Playwright hands it over: the source url is only in the stack. */
const pageError = (message: string, url: string): Error => {
  const error = new Error(message);
  error.stack = `Error: ${message}\n    at assertIsDefined (${url}:94:11)\n    at ${url}:410:5`;
  return error;
};

/** Raise one page error through the gate the lane uses; return what it kept. */
const caught = (error: Error): string[] => {
  const page = new EventEmitter();
  const gate = createErrorGate({ accept: acceptWebviewError });
  const unwatch = gate.watch(page as unknown as Page);
  page.emit('pageerror', error);
  unwatch();
  return gate.errors;
};

test('the shell race from the shell is dropped', () => {
  expect(caught(pageError('Found unexpected null', SHELL))).toEqual([]);
});

test('the same text from the plugin frame fails the gate', () => {
  const errors = caught(pageError('Found unexpected null', PLUGIN));
  expect(errors).toEqual(['pageerror: Found unexpected null']);
  const gate = createErrorGate();
  errors.forEach(gate.record);
  expect(() => gate.verify({})).toThrow();
});

test('the same text from a resource-origin script fails the gate', () => {
  const url = 'https://file+.vscode-resource.vscode-cdn.net/ext/plugins/schema/assets/index.js';
  expect(caught(pageError('Found unexpected null', url))).toEqual([
    'pageerror: Found unexpected null',
  ]);
});

test('a url in the error message is not where it ran', () => {
  expect(caught(pageError('Failed to load https://example.com/x', PLUGIN))).toEqual([
    'pageerror: Failed to load https://example.com/x',
  ]);
});

test('other errors from the shell still fail the gate', () => {
  expect(caught(pageError('Found unexpected null!', SHELL))).toEqual([
    'pageerror: Found unexpected null!',
  ]);
  expect(caught(pageError('boom', SHELL))).toEqual(['pageerror: boom']);
});
