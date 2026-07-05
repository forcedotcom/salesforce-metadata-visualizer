/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

/**
 * Zero-code selection — exclusion rules.
 *
 * Keeps the vibe-edit UI chrome (the select-mode toggle, the marquee overlay,
 * the prompt panel) and other non-content elements OUT of the selectable set,
 * even when auto-discovery would otherwise match them. Auto-discovery keys off
 * generic `data-*-id` conventions, and chrome can legitimately carry such
 * attributes, so an explicit exclusion pass is what keeps "select everything
 * that looks selectable" from grabbing the toolbar.
 *
 * This factors the ad-hoc `exclude?: string[]` handling (previously inlined in
 * autoDOMMarker) into a first-class, mergeable rule set with sensible defaults.
 */

/** A single exclusion rule: elements matching `selector` are not selectable. */
export interface ExclusionRule {
  /** CSS selector; a matched element (or ancestor, if matchDescendants) is excluded. */
  selector: string;
  /** Optional human-readable rationale (surfaces in diagnostics). */
  description?: string;
  /**
   * When true, an element is excluded if it OR any ancestor matches `selector`
   * (everything inside the chrome is excluded). Default false — only the element
   * itself is tested.
   */
  matchDescendants?: boolean;
}

/**
 * Chrome the selection engine itself renders (marquee overlay, toggle, panel),
 * plus common non-content roles. These are always excluded; a plugin can add
 * more via {@link mergeExclusionRules}. Selectors mirror the class names used by
 * MarqueeSelection/useVibeEdit/VibeEditPanel.
 */
export const DEFAULT_EXCLUSION_RULES: ExclusionRule[] = [
  {
    selector: '.mv-vibe-edit-toggle',
    description: 'select-mode toggle button',
    matchDescendants: true,
  },
  { selector: '.mv-marquee-overlay', description: 'marquee drag overlay', matchDescendants: true },
  { selector: '.mv-marquee-rect', description: 'marquee selection rectangle' },
  {
    selector: '.mv-vibe-edit-panel',
    description: 'prompt / chip / submit panel',
    matchDescendants: true,
  },
  { selector: '[role="toolbar"]', description: 'toolbars', matchDescendants: true },
  { selector: '[aria-hidden="true"]', description: 'aria-hidden decorative elements' },
];

/**
 * Merge plugin-supplied overrides onto the defaults, de-duplicating by
 * `selector` (last write wins so a plugin can override a default's flags).
 * Accepts the legacy `string[]` exclude form for backward compatibility.
 */
export function mergeExclusionRules(
  overrides?: ReadonlyArray<ExclusionRule | string>
): ExclusionRule[] {
  const bySelector = new Map<string, ExclusionRule>();
  for (const rule of DEFAULT_EXCLUSION_RULES) {
    bySelector.set(rule.selector, rule);
  }
  for (const raw of overrides ?? []) {
    const rule: ExclusionRule = typeof raw === 'string' ? { selector: raw } : raw;
    if (rule.selector) {
      bySelector.set(rule.selector, rule);
    }
  }
  return Array.from(bySelector.values());
}

/**
 * True if `element` should be excluded from selection under `rules`. A rule's
 * `selector` is matched against the element (and its ancestors when
 * `matchDescendants` is set). Invalid selectors are caught and skipped so one
 * bad rule never breaks discovery.
 */
export function isExcluded(element: HTMLElement, rules: ReadonlyArray<ExclusionRule>): boolean {
  for (const rule of rules) {
    try {
      if (element.matches(rule.selector)) {
        return true;
      }
      if (rule.matchDescendants && typeof element.closest === 'function') {
        if (element.closest(rule.selector)) {
          return true;
        }
      }
    } catch {
      // Invalid CSS selector — skip this rule (non-fatal), keep checking others.
      continue;
    }
  }
  return false;
}

/**
 * Diagnostic: how many of `elements` each rule's selector matches. Useful to
 * spot an over-broad exclusion that is silently hiding content, or a dead rule
 * that matches nothing.
 */
export function exclusionCoverage(
  elements: ReadonlyArray<HTMLElement>,
  rules: ReadonlyArray<ExclusionRule>
): Record<string, number> {
  const coverage: Record<string, number> = {};
  for (const rule of rules) {
    let count = 0;
    for (const el of elements) {
      try {
        if (el.matches(rule.selector)) {
          count++;
        }
      } catch {
        // ignore invalid selector in diagnostics
      }
    }
    coverage[rule.selector] = count;
  }
  return coverage;
}
