/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

/**
 * Centralized library of SVG icons used across templates
 */
export class IconLibrary {
  /**
   * Error icon (circle with X)
   */
  public static getErrorIcon(size: number = 20): string {
    return `
      <svg width="${size}" height="${size}" viewBox="0 0 20 20" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false" style="vertical-align: middle;">
        <circle cx="10" cy="10" r="9" stroke="currentColor" stroke-width="2" fill="none"/>
        <path d="M6 6L14 14M14 6L6 14" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
      </svg>
    `;
  }

  /**
   * Small error icon for inline use
   */
  public static getSmallErrorIcon(size: number = 16): string {
    return `
      <svg width="${size}" height="${size}" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false" style="vertical-align: middle; margin-right: 6px;">
        <circle cx="8" cy="8" r="7" stroke="currentColor" stroke-width="1.5" fill="none"/>
        <path d="M5 5L11 11M11 5L5 11" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>
      </svg>
    `;
  }

  /**
   * File icon
   */
  public static getFileIcon(size: number = 16): string {
    return `
      <svg width="${size}" height="${size}" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false" style="vertical-align: middle; margin-right: 6px;">
        <path d="M9 1H3C2.44772 1 2 1.44772 2 2V14C2 14.5523 2.44772 15 3 15H13C13.5523 15 14 14.5523 14 14V6L9 1Z" stroke="currentColor" stroke-width="1.5" fill="none"/>
        <path d="M9 1V6H14" stroke="currentColor" stroke-width="1.5" fill="none"/>
      </svg>
    `;
  }

  /**
   * Copy icon
   */
  public static getCopyIcon(size: number = 14): string {
    return `
      <svg width="${size}" height="${size}" viewBox="0 0 14 14" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false" style="vertical-align: middle;">
        <rect x="4" y="4" width="8" height="8" rx="1" stroke="currentColor" stroke-width="1.5" fill="none"/>
        <path d="M2 10V3C2 2.44772 2.44772 2 3 2H10" stroke="currentColor" stroke-width="1.5" fill="none"/>
      </svg>
    `;
  }

  /**
   * Retry/refresh icon
   */
  public static getRetryIcon(size: number = 14): string {
    return `
      <svg width="${size}" height="${size}" viewBox="0 0 14 14" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false" style="vertical-align: middle;">
        <path d="M2 7C2 4.23858 4.23858 2 7 2C9.76142 2 12 4.23858 12 7C12 9.76142 9.76142 12 7 12C5.5 12 4.2 11.3 3.3 10.2" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" fill="none"/>
        <path d="M3 12L3 9L6 9" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
      </svg>
    `;
  }
}
