/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import { ViewColumn } from 'vscode';
import { ProCodeVisualizerMode } from '../ProCodeVisualizerMode';

describe('ProCodeVisualizerMode', () => {
  const mode = new ProCodeVisualizerMode();

  it('returns ViewColumn.Beside', () => {
    expect(mode.getViewColumn()).toBe(ViewColumn.Beside);
  });

  it('returns correct panel options', () => {
    expect(mode.getPanelOptions()).toEqual({
      retainContextWhenHidden: false,
      enableFindWidget: true,
    });
  });
});
