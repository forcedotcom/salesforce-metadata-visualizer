/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the MIT License.
 **/
import { XMLParser } from 'fast-xml-parser';

/**
 * Utility for parsing Salesforce XML files
 */
export class SalesforceXMLParser {
  private parser: XMLParser;

  constructor() {
    this.parser = new XMLParser({
      ignoreAttributes: false,
      attributeNamePrefix: '@_',
      textNodeName: '#text',
      parseAttributeValue: true,
      trimValues: true,
    });
  }

  /**
   * Parse XML content
   */
  parse<T = any>(xmlContent: string): T {
    return this.parser.parse(xmlContent);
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
