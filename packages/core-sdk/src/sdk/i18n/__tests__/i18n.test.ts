/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import {
  applyDocumentLang,
  createTranslator,
  directionOf,
  findCatalogGaps,
  getLocale,
  normalizeLocale,
  pseudoLocalize,
  resolveCatalog,
  setMissingTranslationHandler,
  type Catalogs,
} from '../index';

const catalogs: Catalogs = {
  en: { hello: 'Hello', zoom: 'Zoom {percent}', only: 'English only' },
  fr: { hello: 'Bonjour', zoom: 'Zoom {percent}' },
  'pt-BR': { hello: 'Olá (BR)' },
  pt: { hello: 'Olá' },
};

function setDocLang(lang: string): void {
  (globalThis as { document?: unknown }).document = { documentElement: { lang } };
}

afterEach(() => {
  delete (globalThis as { document?: unknown }).document;
  setMissingTranslationHandler(null);
});

describe('normalizeLocale', () => {
  it.each([
    ['fr', 'fr'],
    ['pt_BR', 'pt-BR'],
    ['pt-br', 'pt-BR'],
    ['zh_CN', 'zh-CN'],
    ['zh-cn', 'zh-CN'],
    ['en_US', 'en-US'],
    [' de ', 'de'],
  ])('maps %s to %s', (raw, expected) => {
    expect(normalizeLocale(raw)).toBe(expected);
  });

  it.each(['', 'x', '"><script>', 'en US', 'fr;drop', undefined, null])('rejects %p', (raw) => {
    expect(normalizeLocale(raw as string)).toBeNull();
  });
});

describe('direction and document language', () => {
  it('detects RTL languages', () => {
    expect(directionOf('ar')).toBe('rtl');
    expect(directionOf('he-IL')).toBe('rtl');
    expect(directionOf('fr')).toBe('ltr');
  });

  it('replaces lang and adds dir on the html element', () => {
    const out = applyDocumentLang(
      '<!doctype html><html lang="en" data-x="1"><head></head></html>',
      'ar'
    );
    expect(out).toContain('<html lang="ar" dir="rtl" data-x="1">');
    expect(out.match(/lang=/g)).toHaveLength(1);
  });

  it('adds lang when the element has none', () => {
    expect(applyDocumentLang('<html><body></body></html>', 'fr')).toContain(
      '<html lang="fr" dir="ltr">'
    );
  });
});

describe('getLocale', () => {
  it('falls back to English with no document', () => {
    expect(getLocale()).toBe('en');
  });

  it('reads and normalizes the document language', () => {
    setDocLang('pt_br');
    expect(getLocale()).toBe('pt-BR');
  });

  it('falls back when the document language is malformed', () => {
    setDocLang('???');
    expect(getLocale()).toBe('en');
  });
});

describe('resolveCatalog', () => {
  it('prefers exact, then language, then English', () => {
    expect(resolveCatalog('pt-BR', catalogs).locale).toBe('pt-BR');
    expect(resolveCatalog('pt-PT', catalogs).locale).toBe('pt');
    expect(resolveCatalog('ja', catalogs).locale).toBe('en');
  });
});

describe('createTranslator', () => {
  it('returns English by default and interpolates', () => {
    const t = createTranslator(catalogs);
    expect(t('hello')).toBe('Hello');
    expect(t('zoom', { percent: 150 })).toBe('Zoom 150');
  });

  it('uses the host locale', () => {
    setDocLang('fr');
    expect(createTranslator(catalogs)('hello')).toBe('Bonjour');
  });

  it('falls back to English for a missing key and reports it once', () => {
    setDocLang('fr');
    const seen: Array<{ key: string; locale: string }> = [];
    setMissingTranslationHandler((i) => seen.push(i));
    const t = createTranslator(catalogs);
    expect(t('only')).toBe('English only');
    expect(t('only')).toBe('English only');
    expect(seen).toEqual([{ key: 'only', locale: 'fr' }]);
  });

  it('does not report English lookups', () => {
    const seen: unknown[] = [];
    setMissingTranslationHandler((i) => seen.push(i));
    createTranslator(catalogs)('only');
    expect(seen).toEqual([]);
  });

  it('returns the key itself when even English lacks it', () => {
    expect(createTranslator(catalogs)('nope')).toBe('nope');
  });

  it('pseudo-localizes without touching placeholders', () => {
    setDocLang('en-XA');
    const out = createTranslator(catalogs)('zoom', { percent: 5 });
    expect(out).toContain('5');
    expect(out).not.toContain('{percent}');
    expect(out.startsWith('[')).toBe(true);
    expect(pseudoLocalize('Hi {n}')).toContain('{n}');
  });
});

describe('findCatalogGaps', () => {
  it('lists missing and extra keys per locale', () => {
    const gaps = findCatalogGaps({
      en: { a: '1', b: '2' },
      fr: { a: 'un', c: 'trois' },
    });
    expect(gaps).toEqual({ fr: { missing: ['b'], extra: ['c'] } });
  });

  it('is empty when catalogs match', () => {
    expect(findCatalogGaps({ en: { a: '1' }, fr: { a: 'un' } })).toEqual({});
  });
});
