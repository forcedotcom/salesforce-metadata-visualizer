/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import React, { useEffect, useRef, useState } from 'react';
import { Panel, useReactFlow, useViewport } from '@xyflow/react';
import './ZoomBar.css';
import { sdkT } from '../../i18n/messages';

export interface ZoomBarProps {
  /** Optional legend popover content. When provided, a legend toggle button is rendered. */
  legend?: React.ReactNode;
}

export const ZoomBar: React.FC<ZoomBarProps> = ({ legend }) => {
  const { zoomIn, zoomOut } = useReactFlow();
  const { zoom } = useViewport();
  const [legendOpen, setLegendOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!legendOpen) {
      return;
    }
    const handleClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as HTMLElement)) {
        setLegendOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setLegendOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClick);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [legendOpen]);

  const zoomPercent = `${Math.round(zoom * 100)}%`;

  return (
    <Panel position="bottom-right" style={{ margin: 'var(--mv-spacing-md)', marginBottom: '60px' }}>
      <div className="mv-zoom-bar" ref={containerRef}>
        {legend && (
          <>
            <button
              className={`mv-zoom-bar__btn ${legendOpen ? 'mv-zoom-bar__btn--active' : ''}`}
              onClick={() => setLegendOpen(!legendOpen)}
              aria-label={sdkT('zoom.legend')}
              aria-haspopup="true"
              aria-expanded={legendOpen}
            >
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
                <line
                  x1="6"
                  y1="3.5"
                  x2="14"
                  y2="3.5"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                />
                <line
                  x1="6"
                  y1="8"
                  x2="14"
                  y2="8"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                />
                <line
                  x1="6"
                  y1="12.5"
                  x2="14"
                  y2="12.5"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                />
                <circle cx="3" cy="3.5" r="1.5" fill="currentColor" />
                <circle cx="3" cy="8" r="1.5" fill="currentColor" />
                <circle cx="3" cy="12.5" r="1.5" fill="currentColor" />
              </svg>
            </button>
            <span className="mv-zoom-bar__divider" />
          </>
        )}
        <button
          className="mv-zoom-bar__btn"
          onClick={() => zoomOut()}
          aria-label={sdkT('zoom.out')}
        >
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
            <circle cx="7" cy="7" r="5.5" stroke="currentColor" strokeWidth="1.5" />
            <line
              x1="11"
              y1="11"
              x2="14"
              y2="14"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
            />
            <line
              x1="4.5"
              y1="7"
              x2="9.5"
              y2="7"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
            />
          </svg>
        </button>
        <span className="mv-zoom-bar__level">{zoomPercent}</span>
        <button className="mv-zoom-bar__btn" onClick={() => zoomIn()} aria-label={sdkT('zoom.in')}>
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
            <circle cx="7" cy="7" r="5.5" stroke="currentColor" strokeWidth="1.5" />
            <line
              x1="11"
              y1="11"
              x2="14"
              y2="14"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
            />
            <line
              x1="4.5"
              y1="7"
              x2="9.5"
              y2="7"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
            />
            <line
              x1="7"
              y1="4.5"
              x2="7"
              y2="9.5"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
            />
          </svg>
        </button>
        {legend && legendOpen && legend}
      </div>
    </Panel>
  );
};
