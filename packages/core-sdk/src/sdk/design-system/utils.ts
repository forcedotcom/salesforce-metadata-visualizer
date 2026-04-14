/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

/**
 * Generic CSS Variable Resolution Utilities
 *
 * Provides simple, generic utilities for resolving CSS variables at runtime.
 * No plugin-specific logic, no fallback values, no hardcoded CSS variables.
 */

/**
 * Typed view of browser globals for safe access in universal code
 */
interface BrowserGlobalThis {
  window?: Window;
  document?: Document;
  getComputedStyle?: typeof getComputedStyle;
}

const browserGlobals = globalThis as unknown as BrowserGlobalThis;

/**
 * Check if we're in a browser/webview context where DOM is available
 */
function isBrowserContext(): boolean {
  return (
    typeof browserGlobals.window !== 'undefined' && typeof browserGlobals.document !== 'undefined'
  );
}

/**
 * Get the computed value of a CSS variable from the document root
 *
 * @param variable - CSS variable name (e.g., '--mv-bg-primary')
 * @returns The computed value from the document root, or variable name if not in browser context
 *
 * @example
 * ```typescript
 * import { getCSSVariableValue } from '@salesforce/metadata-core-sdk';
 *
 * const primaryBg = getCSSVariableValue('--mv-bg-primary');
 * // Returns actual computed color like "#3c3c3c"
 * ```
 */
export function getCSSVariableValue(variable: string): string {
  if (!isBrowserContext()) {
    // Return the variable name itself as fallback when not in browser context
    // This allows the code to work in Node.js context without errors
    return variable;
  }

  const doc = browserGlobals.document;
  const computedStyleFn = browserGlobals.getComputedStyle;

  if (!doc || !computedStyleFn) {
    return variable;
  }

  return computedStyleFn(doc.documentElement).getPropertyValue(variable).trim();
}

/**
 * Get multiple CSS variables at once
 *
 * @param variables - Array of CSS variable names
 * @returns Object mapping variable names to their computed values
 *
 * @example
 * ```typescript
 * const values = getCSSVariableValues(['--mv-bg-primary', '--mv-text-primary']);
 * // Returns: { '--mv-bg-primary': '#3c3c3c', '--mv-text-primary': '#cccccc' }
 * ```
 */
export function getCSSVariableValues(variables: string[]): Record<string, string> {
  const result: Record<string, string> = {};
  variables.forEach((variable) => {
    result[variable] = getCSSVariableValue(variable);
  });
  return result;
}

/**
 * Resolve token object to computed values
 * Recursively resolves nested token structures by replacing CSS variable names with their computed values
 *
 * @param tokens - Token object with CSS variable names
 * @returns New object with same structure but computed values instead of variable names
 *
 * @example
 * ```typescript
 * import { colorTokens, resolveTokens } from '@salesforce/metadata-core-sdk';
 *
 * const resolved = resolveTokens(colorTokens);
 * // resolved.backgrounds.primary is now "#3c3c3c" instead of "--mv-bg-primary"
 * ```
 */
export function resolveTokens<T extends Record<string, unknown>>(tokens: T): T {
  const resolved = {} as T;

  for (const [key, value] of Object.entries(tokens)) {
    if (typeof value === 'string' && value.startsWith('--')) {
      // This is a CSS variable name, resolve it

      resolved[key as keyof T] = getCSSVariableValue(value) as T[keyof T];
    } else if (typeof value === 'object' && value !== null) {
      // This is a nested object, recurse

      resolved[key as keyof T] = resolveTokens(value as Record<string, unknown>) as T[keyof T];
    } else {
      // This is some other value, keep as-is

      resolved[key as keyof T] = value as T[keyof T];
    }
  }

  return resolved;
}

/**
 * Helper to wrap a CSS variable name in var() for CSS usage
 *
 * @param variable - CSS variable name (e.g., '--mv-bg-primary')
 * @returns CSS var() function (e.g., 'var(--mv-bg-primary)')
 *
 * @example
 * ```typescript
 * import { colorTokens, cssVar } from '@salesforce/metadata-core-sdk';
 *
 * element.style.backgroundColor = cssVar(colorTokens.backgrounds.primary);
 * // Sets backgroundColor to 'var(--mv-bg-primary)'
 * ```
 */
export function cssVar(variable: string): string {
  return `var(${variable})`;
}
