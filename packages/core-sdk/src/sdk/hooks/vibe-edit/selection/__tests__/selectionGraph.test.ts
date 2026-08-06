/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import { sfdxPath, hashString, structuralId } from '../selectionGraph.js';

describe('hashString', () => {
  it('is deterministic', () => {
    expect(hashString('objects/Account')).toBe(hashString('objects/Account'));
  });

  it('produces 8 hex chars', () => {
    expect(hashString('anything')).toMatch(/^[0-9a-f]{8}$/);
  });

  it('differs for different inputs and handles empty string', () => {
    expect(hashString('a')).not.toBe(hashString('b'));
    expect(hashString('')).toMatch(/^[0-9a-f]{8}$/);
  });
});

describe('structuralId', () => {
  it('is deterministic for the same data path (host + render agree)', () => {
    expect(structuralId('obj_1', 'field', 'Industry')).toBe(
      structuralId('obj_1', 'field', 'Industry')
    );
  });

  it('prefixes with the type and is 8-hex-suffixed', () => {
    expect(structuralId('', 'object', 'Account')).toMatch(/^object_[0-9a-f]{8}$/);
  });

  it('distinguishes same-name siblings by index', () => {
    expect(structuralId('p', 'field', 'Name', 0)).not.toBe(structuralId('p', 'field', 'Name', 1));
  });

  it('distinguishes nodes by parent', () => {
    expect(structuralId('Account', 'field', 'Name')).not.toBe(
      structuralId('Contact', 'field', 'Name')
    );
  });
});

describe('sfdxPath', () => {
  it('builds the object-meta path for an object', () => {
    expect(sfdxPath({ type: 'object', apiName: 'Account' })).toBe(
      'objects/Account/Account.object-meta.xml'
    );
  });

  it('attributes an INLINE field to its parent object file', () => {
    expect(sfdxPath({ type: 'field', apiName: 'Industry', parentApiName: 'Account' })).toBe(
      'objects/Account/Account.object-meta.xml'
    );
  });

  it('gives a DECOMPOSED field its own field-meta file', () => {
    expect(
      sfdxPath({ type: 'field', apiName: 'Industry', parentApiName: 'Account', decomposed: true })
    ).toBe('objects/Account/fields/Industry.field-meta.xml');
  });

  it('honors a custom objectsRoot', () => {
    expect(
      sfdxPath({ type: 'object', apiName: 'Account', objectsRoot: 'force-app/main/objects' })
    ).toBe('force-app/main/objects/Account/Account.object-meta.xml');
  });

  it('returns undefined when a field lacks its parent object', () => {
    expect(sfdxPath({ type: 'field', apiName: 'Industry' })).toBeUndefined();
  });

  it('returns undefined for node kinds it does not resolve (plugin sets filePath directly)', () => {
    expect(sfdxPath({ type: 'region', apiName: 'header' })).toBeUndefined();
  });
});
