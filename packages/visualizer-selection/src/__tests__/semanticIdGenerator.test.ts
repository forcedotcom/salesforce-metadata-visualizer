/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import {
  generateId,
  hashString,
  inspectPath,
  detectCollisions,
} from '../selection/zeroCode/semanticIdGenerator.js';
import { ID_ATTR } from '../selection/types.js';

/**
 * Minimal HTMLElement fake — only the members semanticIdGenerator touches
 * (tagName, parentElement, children, getAttribute). Enough to exercise the
 * path-hash logic without a DOM. `children` is a tiny HTMLCollection-like shim.
 */
interface FakeEl {
  tagName: string;
  parentElement: FakeEl | null;
  children: { length: number; item: (i: number) => FakeEl | null };
  attrs: Record<string, string>;
}

function el(tagName: string, attrs: Record<string, string> = {}): FakeEl {
  return {
    tagName: tagName.toUpperCase(),
    parentElement: null,
    children: { length: 0, item: () => null },
    attrs,
  };
}

/** Wire a parent with the given ordered children, setting each child's parent. */
function withChildren(parent: FakeEl, children: FakeEl[]): FakeEl {
  parent.children = { length: children.length, item: (i: number) => children[i] ?? null };
  for (const c of children) {
    c.parentElement = parent;
  }
  return parent;
}

/** Add getAttribute over the attrs bag so the fake satisfies the code path. */
function asHtml(fake: FakeEl): HTMLElement {
  (fake as unknown as { getAttribute: (n: string) => string | null }).getAttribute = (n: string) =>
    fake.attrs[n] ?? null;
  return fake as unknown as HTMLElement;
}

describe('hashString', () => {
  it('is deterministic for the same input', () => {
    expect(hashString('div:0/span:1')).toBe(hashString('div:0/span:1'));
  });

  it('produces 8 hex chars', () => {
    expect(hashString('anything')).toMatch(/^[0-9a-f]{8}$/);
  });

  it('differs for different inputs', () => {
    expect(hashString('a')).not.toBe(hashString('b'));
  });

  it('handles the empty string without throwing', () => {
    expect(hashString('')).toMatch(/^[0-9a-f]{8}$/);
  });
});

describe('inspectPath', () => {
  it('builds a root-first tag:index path (parentless root is not included)', () => {
    // inspectPath walks up while an element HAS a parent, so the topmost
    // (parentless) node is not emitted — mirroring how real DOM walking stops at
    // <html>. Here `root` is that parentless node, so it is excluded.
    const root = el('div');
    const mid = el('ul');
    const leaf = el('li');
    withChildren(root, [mid]);
    withChildren(mid, [el('li'), leaf]); // leaf is the 2nd <li>
    expect(inspectPath(asHtml(leaf))).toBe('ul:0/li:1');
  });

  it('indexes only same-tag siblings', () => {
    const root = el('div');
    const span = el('span');
    withChildren(root, [el('a'), el('a'), span]); // span is first (and only) span
    expect(inspectPath(asHtml(span))).toBe('span:0');
  });

  it('is stable: same structural position yields same path', () => {
    const build = (): FakeEl => {
      const r = el('section');
      const p = el('p');
      withChildren(r, [p]);
      return p;
    };
    expect(inspectPath(asHtml(build()))).toBe(inspectPath(asHtml(build())));
  });
});

describe('generateId', () => {
  it('prefers an explicit id (source=explicit)', () => {
    expect(generateId(asHtml(el('div')), 'Account')).toEqual({ id: 'Account', source: 'explicit' });
  });

  it('falls back to an existing data-mv-id (source=inferred)', () => {
    const e = asHtml(el('div', { [ID_ATTR]: 'Contact::Name' }));
    expect(generateId(e)).toEqual({ id: 'Contact::Name', source: 'inferred' });
  });

  it('generates a path-hash id when nothing else is available (source=generated)', () => {
    const root = el('div');
    const leaf = el('span');
    withChildren(root, [leaf]);
    const result = generateId(asHtml(leaf));
    expect(result.source).toBe('generated');
    expect(result.id).toMatch(/^auto_[0-9a-f]{8}$/);
  });

  it('empty explicit id does not count as explicit', () => {
    const e = asHtml(el('div', { [ID_ATTR]: 'fallback' }));
    expect(generateId(e, '').source).toBe('inferred');
  });
});

describe('detectCollisions', () => {
  it('reports ids claimed by more than one element', () => {
    const a = asHtml(el('div'));
    const b = asHtml(el('div'));
    const c = asHtml(el('div'));
    const collisions = detectCollisions([
      { element: a, id: 'dup' },
      { element: b, id: 'dup' },
      { element: c, id: 'unique' },
    ]);
    expect(collisions).toEqual([{ id: 'dup', count: 2 }]);
  });

  it('returns empty when all ids are unique', () => {
    expect(detectCollisions([{ element: asHtml(el('div')), id: 'x' }])).toEqual([]);
  });
});
