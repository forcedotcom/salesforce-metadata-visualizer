/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import {
  DEFAULT_EXCLUSION_RULES,
  mergeExclusionRules,
  isExcluded,
  exclusionCoverage,
  type ExclusionRule,
} from '../selection/zeroCode/exclusionRules.js';

/**
 * Minimal HTMLElement fake driven by a set of "matching" selectors: `matches`
 * returns true when the queried selector is in the element's own set; `closest`
 * returns the element when any ancestor (including self) matches. Enough to
 * exercise isExcluded/exclusionCoverage without a DOM.
 */
function fakeEl(ownSelectors: string[], ancestorSelectors: string[] = []): HTMLElement {
  const own = new Set(ownSelectors);
  const anc = new Set([...ownSelectors, ...ancestorSelectors]);
  return {
    matches: (sel: string) => {
      if (sel === 'INVALID((') {
        throw new SyntaxError('bad selector');
      }
      return own.has(sel);
    },
    closest: (sel: string) => (anc.has(sel) ? ({} as HTMLElement) : null),
  } as unknown as HTMLElement;
}

describe('mergeExclusionRules', () => {
  it('returns the defaults when given no overrides', () => {
    expect(mergeExclusionRules()).toEqual(DEFAULT_EXCLUSION_RULES);
  });

  it('accepts the legacy string[] form and appends as rules', () => {
    const merged = mergeExclusionRules(['.custom-chrome']);
    expect(merged).toContainEqual({ selector: '.custom-chrome' });
    expect(merged.length).toBe(DEFAULT_EXCLUSION_RULES.length + 1);
  });

  it('de-duplicates by selector with last-write-wins', () => {
    const override: ExclusionRule = { selector: '[role="toolbar"]', description: 'my toolbar' };
    const merged = mergeExclusionRules([override]);
    const toolbarRules = merged.filter((r) => r.selector === '[role="toolbar"]');
    expect(toolbarRules).toHaveLength(1);
    expect(toolbarRules[0].description).toBe('my toolbar');
  });

  it('ignores entries with an empty selector', () => {
    const merged = mergeExclusionRules([{ selector: '' }]);
    expect(merged).toEqual(DEFAULT_EXCLUSION_RULES);
  });
});

describe('isExcluded', () => {
  const rules: ExclusionRule[] = [
    { selector: '.chrome' },
    { selector: '.panel', matchDescendants: true },
  ];

  it('excludes an element that matches a rule directly', () => {
    expect(isExcluded(fakeEl(['.chrome']), rules)).toBe(true);
  });

  it('does not exclude an unrelated element', () => {
    expect(isExcluded(fakeEl(['.content']), rules)).toBe(false);
  });

  it('excludes a descendant when matchDescendants is set', () => {
    // element itself does not match .panel, but an ancestor does
    expect(isExcluded(fakeEl([], ['.panel']), rules)).toBe(true);
  });

  it('does NOT exclude a descendant when matchDescendants is unset', () => {
    // ancestor matches .chrome but that rule is self-only
    expect(isExcluded(fakeEl([], ['.chrome']), rules)).toBe(false);
  });

  it('skips an invalid selector without throwing, still checks others', () => {
    const withBad: ExclusionRule[] = [{ selector: 'INVALID((' }, { selector: '.chrome' }];
    expect(isExcluded(fakeEl(['.chrome']), withBad)).toBe(true);
  });
});

describe('exclusionCoverage', () => {
  it('counts how many elements each selector matches', () => {
    const els = [fakeEl(['.a']), fakeEl(['.a']), fakeEl(['.b'])];
    const cov = exclusionCoverage(els, [
      { selector: '.a' },
      { selector: '.b' },
      { selector: '.c' },
    ]);
    expect(cov).toEqual({ '.a': 2, '.b': 1, '.c': 0 });
  });
});
