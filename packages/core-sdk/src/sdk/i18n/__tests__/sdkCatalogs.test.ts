/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import { findCatalogGaps } from '../index';
import { sdkCatalogs, sdkT } from '../messages';

const setDocLang = (lang: string): void => {
  (globalThis as { document?: unknown }).document = { documentElement: { lang } };
};

describe('sdk catalogs', () => {
  afterAll(() => {
    delete (globalThis as { document?: unknown }).document;
  });

  it('has no missing or extra keys in any locale', () => {
    const gaps = findCatalogGaps(sdkCatalogs);
    for (const [locale, gap] of Object.entries(gaps)) {
      expect({ locale, ...gap }).toEqual({ locale, missing: [], extra: [] });
    }
  });

  it('keeps interpolation placeholders consistent across locales', () => {
    const placeholders = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join(',');
    for (const [locale, catalog] of Object.entries(sdkCatalogs)) {
      for (const [key, value] of Object.entries(catalog)) {
        expect([locale, key, placeholders(value)]).toEqual([
          locale,
          key,
          placeholders(sdkCatalogs.en[key]),
        ]);
      }
    }
  });

  it('translates using the document language', () => {
    setDocLang('fr');
    expect(sdkT('zoom.in')).toBe('Zoom avant');
    expect(sdkT('composer.removed', { label: 'Account', count: 2 })).toBe(
      'Account retiré, 2 sélectionné(s)'
    );
    setDocLang('en');
    expect(sdkT('zoom.in')).toBe('Zoom in');
  });
});
