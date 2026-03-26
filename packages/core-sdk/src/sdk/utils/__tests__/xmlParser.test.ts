/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import { SalesforceXMLParser } from '../xmlParser.js';

describe('SalesforceXMLParser', () => {
  describe('parse', () => {
    it('parses simple XML', () => {
      const parser = new SalesforceXMLParser();
      const result = parser.parse('<root><name>Test</name></root>');
      expect(result).toEqual({ root: { name: 'Test' } });
    });

    it('parses nested XML', () => {
      const parser = new SalesforceXMLParser();
      const result = parser.parse('<root><parent><child>value</child></parent></root>');
      expect(result).toEqual({ root: { parent: { child: 'value' } } });
    });

    it('parses XML with attributes', () => {
      const parser = new SalesforceXMLParser();
      const result = parser.parse('<root><item id="1">text</item></root>');
      expect(result.root.item['@_id']).toBe(1);
      expect(result.root.item['#text']).toBe('text');
    });
  });

  describe('constructor with custom config', () => {
    it('merges custom config with defaults', () => {
      const parser = new SalesforceXMLParser({ trimValues: false });
      const result = parser.parse('<root><name>  spaced  </name></root>');
      expect(result.root.name).toBe('  spaced  ');
    });
  });

  describe('createCustomParser', () => {
    it('creates an XMLParser with custom config', () => {
      const customParser = SalesforceXMLParser.createCustomParser({
        ignoreAttributes: true,
      });
      const result = customParser.parse('<root><item id="1">text</item></root>');
      expect(result.root.item).toBe('text');
    });
  });

  describe('arrayify', () => {
    it('returns empty array for undefined', () => {
      expect(SalesforceXMLParser.arrayify(undefined)).toEqual([]);
    });

    it('wraps single value in array', () => {
      expect(SalesforceXMLParser.arrayify('hello')).toEqual(['hello']);
    });

    it('returns array as-is', () => {
      const arr = [1, 2, 3];
      expect(SalesforceXMLParser.arrayify(arr)).toBe(arr);
    });
  });

  describe('getText', () => {
    it('returns string input directly', () => {
      expect(SalesforceXMLParser.getText('hello')).toBe('hello');
    });

    it('returns #text property from element', () => {
      expect(SalesforceXMLParser.getText({ '#text': 'content' })).toBe('content');
    });

    it('returns empty string for null', () => {
      expect(SalesforceXMLParser.getText(null)).toBe('');
    });

    it('returns empty string for undefined', () => {
      expect(SalesforceXMLParser.getText(undefined)).toBe('');
    });
  });

  describe('hasContent', () => {
    it('returns false for undefined', () => {
      expect(SalesforceXMLParser.hasContent(undefined)).toBe(false);
    });

    it('returns false for null', () => {
      expect(SalesforceXMLParser.hasContent(null)).toBe(false);
    });

    it('returns false for empty string', () => {
      expect(SalesforceXMLParser.hasContent('')).toBe(false);
    });

    it('returns true for non-empty string', () => {
      expect(SalesforceXMLParser.hasContent('value')).toBe(true);
    });

    it('returns true for number zero', () => {
      expect(SalesforceXMLParser.hasContent(0)).toBe(true);
    });

    it('returns true for object', () => {
      expect(SalesforceXMLParser.hasContent({})).toBe(true);
    });
  });
});
