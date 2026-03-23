/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import { ViewColumn } from 'vscode';
import { EasyVisualizerMode } from '../EasyVisualizerMode';

describe('EasyVisualizerMode', () => {
  const mode = new EasyVisualizerMode();

  it('returns ViewColumn.Active', () => {
    expect(mode.getViewColumn()).toBe(ViewColumn.Active);
  });

  it('returns correct panel options', () => {
    expect(mode.getPanelOptions()).toEqual({
      retainContextWhenHidden: true,
      enableFindWidget: false,
    });
  });
});
