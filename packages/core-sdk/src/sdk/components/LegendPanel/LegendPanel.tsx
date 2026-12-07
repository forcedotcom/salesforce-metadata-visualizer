/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import React from 'react';
import './LegendPanel.css';
import { sdkT } from '../../i18n/messages';

export interface LegendItem {
  /** Stable key for React list rendering. */
  key: string;
  /** Visual marker (swatch, line, svg, etc.) rendered in the icon slot. */
  icon: React.ReactNode;
  /** Label text shown to the right of the icon. */
  label: string;
}

export interface LegendPanelProps {
  /** Items to render. Each item provides its own icon node. */
  items: LegendItem[];
  /** Optional header text. Defaults to "LEGEND". */
  header?: string;
}

export const LegendPanel: React.FC<LegendPanelProps> = ({
  items,
  header = sdkT('legend.header'),
}) => (
  <div className="mv-legend-panel">
    <div className="mv-legend-panel__header">{header}</div>
    <div className="mv-legend-panel__body">
      {items.map((item) => (
        <div key={item.key} className="mv-legend-panel__item">
          <span className="mv-legend-panel__icon">{item.icon}</span>
          {item.label}
        </div>
      ))}
    </div>
  </div>
);
