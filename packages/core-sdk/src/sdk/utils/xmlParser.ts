/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/
import { XMLParser, X2jOptions } from 'fast-xml-parser';

/**
 * Generic utility for parsing Salesforce XML files
 * Provides basic XML parsing capabilities - plugins handle their own metadata-specific logic
 */
export class SalesforceXMLParser {
  private parser: XMLParser;

  constructor(config?: Partial<X2jOptions>) {
    // Default configuration for most Salesforce metadata
    this.parser = new XMLParser({
      ignoreAttributes: false,
      attributeNamePrefix: '@_',
      textNodeName: '#text',
      parseAttributeValue: true,
      trimValues: true,
      ...config, // Allow custom configuration override
      // Security: These MUST NOT be overridden by config
      processEntities: false, // Security: Disable entity expansion (prevents DoS)
      htmlEntities: false, // Security: Disable HTML entities
    });
  }

  /**
   * Parse XML content with default configuration
   */
  parse<T = Record<string, unknown>>(xmlContent: string): T {
    return this.parser.parse(xmlContent) as T;
  }

  /**
   * Create a new parser with custom configuration
   * Useful for plugins that need specific XML parsing behavior
   */
  static createCustomParser(config: Partial<X2jOptions>): XMLParser {
    return new XMLParser({
      ignoreAttributes: false,
      attributeNamePrefix: '@_',
      textNodeName: '#text',
      parseAttributeValue: true,
      trimValues: true,
      ...config,
      // Security: These MUST NOT be overridden by config
      processEntities: false, // Security: Disable entity expansion (prevents DoS)
      htmlEntities: false, // Security: Disable HTML entities
    });
  }

  /**
   * Convert single value or array to array
   * Useful for handling optional arrays in XML
   */
  static arrayify<T>(value: T | T[] | undefined): T[] {
    if (value === undefined) {
      return [];
    }
    return Array.isArray(value) ? value : [value];
  }

  /**
   * Get text content from XML element
   */
  static getText(element: unknown): string {
    if (typeof element === 'string') {
      return element;
    }
    if (element && typeof element === 'object' && '#text' in element) {
      const textValue = (element as Record<string, unknown>)['#text'];
      return typeof textValue === 'string' ? textValue : String(textValue);
    }
    return '';
  }

  /**
   * Check if element exists and has content
   */
  static hasContent(element: unknown): boolean {
    return element !== undefined && element !== null && element !== '';
  }
}
