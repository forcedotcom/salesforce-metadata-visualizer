/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import type { IFileSystem, MetadataFileInfo } from '@salesforce/metadata-core-sdk';

/**
 * Extracts human-readable labels and metadata info from Salesforce metadata files.
 * Uses lightweight XML parsing to peek at <label> elements without full parse.
 */
export class MetadataLabelExtractor {
  constructor(private readonly fileSystem: IFileSystem) {}

  /**
   * Extract metadata info from a file path.
   *
   * Extracts <label> and <pluralLabel> (if present) from any Salesforce metadata XML file.
   * Works generically across all metadata types by looking for these common elements.
   *
   * @param filePath - Absolute path to metadata file
   * @returns Metadata info with label, or null if extraction fails
   */
  async extract(filePath: string): Promise<MetadataFileInfo | null> {
    try {
      // Read file content
      const result = await this.fileSystem.readFile(filePath);
      if (!result.success) {
        return null;
      }

      const content = result.data || '';

      // Extract labels generically from XML
      const label = this.extractXmlElement(content, 'label');
      const pluralLabel = this.extractXmlElement(content, 'pluralLabel');

      // Only return metadata if we found at least one label
      if (!label && !pluralLabel) {
        return null;
      }

      return {
        label: label || undefined,
        pluralLabel: pluralLabel || undefined,
      };
    } catch (error) {
      // Don't fail visualization if label extraction fails
      // eslint-disable-next-line no-console
      console.warn(`[MetadataLabelExtractor] Failed to extract label for ${filePath}:`, error);
      return null;
    }
  }

  /**
   * Simple regex-based XML element extraction.
   * Lightweight alternative to full XML parser for single-element peek.
   * When looking up `label`, falls back to `masterLabel` (used by some
   * metadata types like CustomField, RecordType) if `label` is absent.
   */
  private extractXmlElement(xml: string, elementName: string): string | null {
    const value = this.matchXmlElement(xml, elementName);
    if (value !== null) {
      return value;
    }
    if (elementName === 'label') {
      return this.matchXmlElement(xml, 'masterLabel');
    }
    return null;
  }

  private matchXmlElement(xml: string, elementName: string): string | null {
    // Match: <elementName>content</elementName>
    // Handles whitespace, CDATA, and basic XML structure
    const regex = new RegExp(
      `<${elementName}[^>]*>\\s*<!\\[CDATA\\[([^\\]]+)\\]\\]>\\s*<\\/${elementName}>|<${elementName}[^>]*>([^<]+)<\\/${elementName}>`,
      'i'
    );
    const match = xml.match(regex);

    if (match) {
      // CDATA content (group 1) or regular content (group 2)
      return (match[1] || match[2]).trim();
    }

    return null;
  }
}
