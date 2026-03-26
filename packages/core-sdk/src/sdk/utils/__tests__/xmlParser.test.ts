/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import { SalesforceXMLParser } from '../xmlParser';

describe('SalesforceXMLParser - Security', () => {
  describe('XML entity expansion DoS protection', () => {
    it('should have processEntities: false that cannot be overridden by custom config', () => {
      // Try to override with processEntities: true
      const parser = new SalesforceXMLParser({ processEntities: true });

      // Attempt to parse XML with entity references
      const xmlWithEntity = '<?xml version="1.0"?><root>&test;</root>';

      // Should not expand entities (processEntities: false is enforced)
      const result = parser.parse(xmlWithEntity);
      expect(result.root).toBe('&test;');
    });

    it('should have htmlEntities: false that cannot be overridden by custom config', () => {
      // Try to override with htmlEntities: true
      const parser = new SalesforceXMLParser({ htmlEntities: true });

      // Attempt to parse XML with HTML entity
      const xmlWithHtmlEntity = '<?xml version="1.0"?><root>&nbsp;</root>';

      // Should not expand HTML entities (htmlEntities: false is enforced)
      const result = parser.parse(xmlWithHtmlEntity);
      expect(result.root).toBe('&nbsp;');
    });

    it('should enforce security options in createCustomParser', () => {
      // Try to create parser with processEntities: true
      const parser = SalesforceXMLParser.createCustomParser({ processEntities: true });

      // Attempt to parse XML with entity references
      const xmlWithEntity = '<?xml version="1.0"?><root>&test;</root>';

      // Should not expand entities (processEntities: false is enforced)
      const result = parser.parse(xmlWithEntity);
      expect(result.root).toBe('&test;');
    });

    it('should defend against Billion Laughs attack (exponential entity expansion)', () => {
      const parser = new SalesforceXMLParser();

      // Billion Laughs attack: nested entities that expand exponentially
      // If expanded, &lol3; → 10x &lol2; → 100x &lol1; → 1000x "lol" (~3KB from ~500B)
      // Real attacks use 9+ levels, expanding to gigabytes
      const billionLaughs = [
        '<?xml version="1.0"?>',
        '<!DOCTYPE lolz [',
        '  <!ENTITY lol1 "lol">',
        '  <!ENTITY lol2 "&lol1;&lol1;&lol1;&lol1;&lol1;&lol1;&lol1;&lol1;&lol1;&lol1;">',
        '  <!ENTITY lol3 "&lol2;&lol2;&lol2;&lol2;&lol2;&lol2;&lol2;&lol2;&lol2;&lol2;">',
        ']>',
        '<root>&lol3;</root>',
      ].join('\n');

      const result = parser.parse(billionLaughs);

      // With processEntities: false, the entity reference is preserved as a literal string
      expect(result.root).toBe('&lol3;');
    });

    it('should defend against XXE (XML External Entity) file read attack', () => {
      const parser = new SalesforceXMLParser();

      // XXE attack: attempts to read sensitive files via external entity
      const xxeAttack = [
        '<?xml version="1.0"?>',
        '<!DOCTYPE foo [',
        '  <!ENTITY xxe SYSTEM "file:///etc/passwd">',
        ']>',
        '<root>&xxe;</root>',
      ].join('\n');

      // The parser should either reject SYSTEM entities entirely (preferred) or not expand them
      // fast-xml-parser rejects SYSTEM keyword in DOCTYPE, which is a strong defense
      expect(() => parser.parse(xxeAttack)).toThrow();
    });
  });

  describe('Utility methods', () => {
    it('should arrayify undefined to empty array', () => {
      const result = SalesforceXMLParser.arrayify(undefined);
      expect(result).toEqual([]);
    });

    it('should arrayify single value to array', () => {
      const result = SalesforceXMLParser.arrayify('test');
      expect(result).toEqual(['test']);
    });

    it('should arrayify array to same array', () => {
      const input = ['test1', 'test2'];
      const result = SalesforceXMLParser.arrayify(input);
      expect(result).toBe(input);
      expect(result).toEqual(['test1', 'test2']);
    });

    it('should getText from string element', () => {
      const result = SalesforceXMLParser.getText('plain text');
      expect(result).toBe('plain text');
    });

    it('should getText from element with #text property', () => {
      const element = { '#text': 'text content' };
      const result = SalesforceXMLParser.getText(element);
      expect(result).toBe('text content');
    });

    it('should getText return empty string for undefined', () => {
      const result = SalesforceXMLParser.getText(undefined);
      expect(result).toBe('');
    });

    it('should getText return empty string for object without #text', () => {
      const result = SalesforceXMLParser.getText({ other: 'value' });
      expect(result).toBe('');
    });

    it('should hasContent return true for non-empty values', () => {
      expect(SalesforceXMLParser.hasContent('test')).toBe(true);
      expect(SalesforceXMLParser.hasContent(0)).toBe(true);
      expect(SalesforceXMLParser.hasContent(false)).toBe(true);
      expect(SalesforceXMLParser.hasContent({ key: 'value' })).toBe(true);
    });

    it('should hasContent return false for empty values', () => {
      expect(SalesforceXMLParser.hasContent(undefined)).toBe(false);
      expect(SalesforceXMLParser.hasContent(null)).toBe(false);
      expect(SalesforceXMLParser.hasContent('')).toBe(false);
    });
  });

  describe('Custom configuration with security enforcement', () => {
    it('should accept custom config while enforcing security options', () => {
      const parser = new SalesforceXMLParser({
        parseAttributeValue: false, // Custom override
        processEntities: true, // Should be ignored (security)
        htmlEntities: true, // Should be ignored (security)
      });

      const xml = '<?xml version="1.0"?><root attr="123">content</root>';
      const result = parser.parse(xml);

      expect(result.root).toEqual({
        '@_attr': '123',
        '#text': 'content',
      });
    });

    it('should allow createCustomParser with custom options while enforcing security', () => {
      const parser = SalesforceXMLParser.createCustomParser({
        ignoreAttributes: true,
        processEntities: true, // Should be ignored (security)
      });

      const xml = '<?xml version="1.0"?><root attr="test">content</root>';
      const result = parser.parse(xml);

      expect(result.root).toBe('content');
    });
  });
});
