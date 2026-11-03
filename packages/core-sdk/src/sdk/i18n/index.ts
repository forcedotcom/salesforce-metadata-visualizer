/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

/**
 * File-based localization for visualizer UIs.
 *
 * Every user-visible string a plugin or the SDK renders lives in a per-locale
 * catalog that ships inside the bundle (no runtime lookup, no org connection).
 * The host supplies only the user's locale: it arrives as the document's
 * `<html lang>`, so no plugin needs any extra wiring to read it.
 *
 * Scope: fixed text we render (chrome, legends, controls, metadata-type
 * vocabulary). Labels a user authored in their own metadata are shown exactly as
 * written; they are never translated here.
 */

/** Flat key → template map for one locale. Templates may contain `{name}` placeholders. */
export type Catalog = Record<string, string>;
/** Locale → catalog. Must contain {@link FALLBACK_LOCALE}. */
export type Catalogs = Record<string, Catalog>;
export type TranslateParams = Record<string, string | number>;

export const FALLBACK_LOCALE = 'en';
/** Pseudo-locale: accented + padded text, used to catch hard-coded strings and truncation. */
export const PSEUDO_LOCALE = 'en-XA';

const RTL_LANGUAGES = new Set(['ar', 'he', 'fa', 'ur', 'ps', 'sd', 'yi', 'dv', 'ug']);

/**
 * Canonicalize a locale identifier from any host into a BCP-47 tag.
 *
 * Hosts disagree on format: Salesforce uses `zh_CN` / `pt_BR`, VS Code uses
 * `zh-cn` / `pt-br`, browsers use `zh-CN`. All of them map to `zh-CN` / `pt-BR`.
 * Returns `null` for anything that is not a well-formed tag, so callers can reject
 * it rather than embed an attacker-controlled string in markup.
 */
export function normalizeLocale(raw: string | null | undefined): string | null {
  if (typeof raw !== 'string') {
    return null;
  }
  const dashed = raw.trim().replace(/_/g, '-');
  if (!/^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8}){0,3}$/.test(dashed)) {
    return null;
  }
  try {
    return Intl.getCanonicalLocales(dashed)[0] ?? null;
  } catch {
    return null;
  }
}

/** True when the locale's language is written right-to-left. */
export function isRtl(locale: string): boolean {
  return RTL_LANGUAGES.has(locale.split('-')[0].toLowerCase());
}

/** `rtl` or `ltr` for a locale, for the document `dir` attribute. */
export function directionOf(locale: string): 'rtl' | 'ltr' {
  return isRtl(locale) ? 'rtl' : 'ltr';
}

/**
 * Set the document language and direction on the root `<html>` element of an HTML
 * string. Replaces existing `lang` / `dir` attributes (plugin shells ship
 * `lang="en"`) or adds them. `locale` MUST already be validated with
 * {@link normalizeLocale}.
 */
export function applyDocumentLang(html: string, locale: string): string {
  return html.replace(/<html\b([^>]*)>/i, (_match, attrs: string) => {
    const rest = attrs
      .replace(/\slang\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/i, '')
      .replace(/\sdir\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/i, '');
    return `<html lang="${locale}" dir="${directionOf(locale)}"${rest}>`;
  });
}

/** The locale the host gave this document (via `<html lang>`), or English. */
export function getLocale(): string {
  if (typeof document === 'undefined') {
    return FALLBACK_LOCALE;
  }
  return normalizeLocale(document.documentElement.lang) ?? FALLBACK_LOCALE;
}

/**
 * Pick the catalog for a locale: exact (`pt-BR`) → language (`pt`) → English.
 * Returns the matched locale key alongside the catalog.
 */
export function resolveCatalog(
  locale: string,
  catalogs: Catalogs
): { locale: string; catalog: Catalog } {
  const language = locale.split('-')[0];
  for (const candidate of [locale, language]) {
    if (catalogs[candidate]) {
      return { locale: candidate, catalog: catalogs[candidate] };
    }
  }
  return { locale: FALLBACK_LOCALE, catalog: catalogs[FALLBACK_LOCALE] ?? {} };
}

const ACCENTS: Record<string, string> = {
  a: 'à',
  e: 'é',
  i: 'î',
  o: 'ö',
  u: 'ü',
  c: 'ç',
  n: 'ñ',
  y: 'ý',
  A: 'Â',
  E: 'È',
  I: 'Ï',
  O: 'Ô',
  U: 'Û',
  C: 'Ç',
  N: 'Ñ',
  Y: 'Ý',
};

/** Accent the text and pad it ~35%, leaving `{placeholders}` intact. */
export function pseudoLocalize(text: string): string {
  const body = text.replace(/\{[^}]+\}|./g, (m) => (m.length > 1 ? m : (ACCENTS[m] ?? m)));
  return `[${body}${'~'.repeat(Math.ceil(text.length * 0.35))}]`;
}

export type MissingTranslationHandler = (info: { key: string; locale: string }) => void;
let missingHandler: MissingTranslationHandler | null = null;

/**
 * Register a callback fired when a non-English locale lacks a key and falls back
 * to English. Hosts use it to emit `viz_missing_translation` telemetry.
 */
export function setMissingTranslationHandler(handler: MissingTranslationHandler | null): void {
  missingHandler = handler;
}

function interpolate(template: string, params?: TranslateParams): string {
  if (!params) {
    return template;
  }
  return template.replace(/\{(\w+)\}/g, (m, name: string) =>
    name in params ? String(params[name]) : m
  );
}

/** Build a `t()` bound to one set of catalogs (which must include `en`). */
export function createTranslator(catalogs: Catalogs) {
  const reported = new Set<string>();
  return function t(key: string, params?: TranslateParams): string {
    const locale = getLocale();
    const english = catalogs[FALLBACK_LOCALE]?.[key] ?? key;
    if (locale === PSEUDO_LOCALE) {
      return interpolate(pseudoLocalize(english), params);
    }
    const { locale: matched, catalog } = resolveCatalog(locale, catalogs);
    const hit = catalog[key];
    if (hit === undefined && matched !== FALLBACK_LOCALE && missingHandler) {
      const id = `${matched}:${key}`;
      if (!reported.has(id)) {
        reported.add(id);
        missingHandler({ key, locale: matched });
      }
    }
    return interpolate(hit ?? english, params);
  };
}

/**
 * Report keys that differ between English and each other locale. Use in a unit
 * test per catalog set so a new English string can never ship untranslated-by-omission.
 */
export function findCatalogGaps(
  catalogs: Catalogs
): Record<string, { missing: string[]; extra: string[] }> {
  const english = Object.keys(catalogs[FALLBACK_LOCALE] ?? {});
  const gaps: Record<string, { missing: string[]; extra: string[] }> = {};
  for (const [locale, catalog] of Object.entries(catalogs)) {
    if (locale === FALLBACK_LOCALE) {
      continue;
    }
    const keys = Object.keys(catalog);
    const missing = english.filter((k) => !(k in catalog));
    const extra = keys.filter((k) => !english.includes(k));
    if (missing.length || extra.length) {
      gaps[locale] = { missing, extra };
    }
  }
  return gaps;
}

/** Format a number for the host-supplied locale. */
export function formatNumber(value: number, options?: Intl.NumberFormatOptions): string {
  return new Intl.NumberFormat(getLocale(), options).format(value);
}

/** Format a date/time for the host-supplied locale. */
export function formatDate(value: Date | number, options?: Intl.DateTimeFormatOptions): string {
  return new Intl.DateTimeFormat(getLocale(), options).format(value);
}
