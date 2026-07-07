/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import { Logger } from '../logger.js';

describe('Logger', () => {
  let logger: Logger;

  beforeEach(() => {
    logger = new Logger('TestPrefix');
    jest.spyOn(console, 'log').mockImplementation();
    jest.spyOn(console, 'warn').mockImplementation();
    jest.spyOn(console, 'error').mockImplementation();
    jest.spyOn(console, 'debug').mockImplementation();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('info() calls console.log with formatted prefix', () => {
    logger.info('test message', 'extra');
    expect(console.log).toHaveBeenCalledWith('[TestPrefix] \u2139\uFE0F test message', 'extra');
  });

  it('warn() calls console.warn with formatted prefix', () => {
    logger.warn('warning msg');
    expect(console.warn).toHaveBeenCalledWith('[TestPrefix] \u26A0\uFE0F warning msg');
  });

  it('error() calls console.error with formatted prefix', () => {
    logger.error('error msg', { detail: 1 });
    expect(console.error).toHaveBeenCalledWith('[TestPrefix] \u274C error msg', { detail: 1 });
  });

  it('debug() calls console.debug with formatted prefix', () => {
    logger.debug('debug msg');
    expect(console.debug).toHaveBeenCalledWith('[TestPrefix] \uD83D\uDD0D debug msg');
  });

  it('success() calls console.log with formatted prefix', () => {
    logger.success('done');
    expect(console.log).toHaveBeenCalledWith('[TestPrefix] \u2705 done');
  });

  describe('child', () => {
    it('creates a logger with combined prefix', () => {
      const child = logger.child('SubModule');
      child.info('child message');
      expect(console.log).toHaveBeenCalledWith('[TestPrefix:SubModule] \u2139\uFE0F child message');
    });
  });
});
