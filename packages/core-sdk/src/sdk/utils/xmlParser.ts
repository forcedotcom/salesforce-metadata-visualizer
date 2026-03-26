/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/
import { XMLParser } from 'fast-xml-parser';

/**
 * Generic utility for parsing Salesforce XML files
 * Provides basic XML parsing capabilities - plugins handle their own metadata-specific logic
 */
export class SalesforceXMLParser {
  private parser: XMLParser;

  constructor(config?: any) {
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
  parse<T = any>(xmlContent: string): T {
    return this.parser.parse(xmlContent);
  }

  /**
   * Create a new parser with custom configuration
   * Useful for plugins that need specific XML parsing behavior
   */
  static createCustomParser(config: any): XMLParser {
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
  static getText(element: any): string {
    if (typeof element === 'string') {
      return element;
    }
    if (element && element['#text']) {
      return element['#text'];
    }
    return '';
  }

  /**
   * Check if element exists and has content
   */
  static hasContent(element: any): boolean {
    return element !== undefined && element !== null && element !== '';
  }
}
