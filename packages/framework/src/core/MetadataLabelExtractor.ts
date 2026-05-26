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

  /**
   * Find the first `<elementName>` that is a *direct child of the root element*
   * and return its trimmed text content (CDATA payload extracted).
   *
   * Why a depth-tracking scan instead of a single regex:
   *  - A naive `xml.match(<elementName>...)` returns the first occurrence in document
   *    order. In a CustomObject like
   *    `<CustomObject><nameField><label>X</label></nameField><label>Y</label></CustomObject>`
   *    that would yield `X` instead of the root label `Y`. Salesforce doesn't
   *    guarantee element ordering inside metadata files, so we can't rely on the
   *    root label appearing first.
   *  - We therefore tokenize the XML, track nesting depth, and only treat an
   *    `<elementName>` as a hit when its parent depth is 1 (i.e. the parent is
   *    the root element itself).
   *
   * Other correctness notes baked in here:
   *  - `elementName` is escaped with `escapeRegExp` before interpolation so callers
   *    passing names with regex metacharacters (e.g. `.`) can't change the pattern.
   *  - XML element names are case-sensitive — no `i` flag.
   *  - CDATA content is matched lazily with `[\s\S]*?` so labels containing `]`
   *    (e.g. `Bracket]Label`) survive intact. The previous `[^\]]+` truncated at
   *    the first `]`.
   */
  private matchXmlElement(xml: string, elementName: string): string | null {
    const escapedName = escapeRegExp(elementName);
    const closingTagRe = new RegExp(`<\\/${escapedName}\\s*>`, 'g');

    // Token-by-token XML scanner. Alternatives are ordered so that prolog/comments/
    // CDATA absorb their entire content first — that prevents angle brackets inside
    // them from being mis-counted as tags. Self-closing tags (alt 5) are matched
    // before generic open tags (alt 6) so `<foo .../>` isn't mis-parsed as an open.
    const tokenRe =
      /<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>|<\?[\s\S]*?\?>|<\/([A-Za-z_][\w.\-:]*)\s*>|<([A-Za-z_][\w.\-:]*)([^>]*?)\/\s*>|<([A-Za-z_][\w.\-:]*)([^>]*?)>/g;

    let depth = 0;
    let token: RegExpExecArray | null;

    while ((token = tokenRe.exec(xml)) !== null) {
      const closingName = token[1];
      const selfClosingName = token[2];
      const openingName = token[4];

      if (closingName) {
        depth--;
        continue;
      }
      if (selfClosingName) {
        // Self-closing — depth unchanged.
        continue;
      }
      if (openingName === undefined) {
        // Comment / CDATA / prolog absorbed by an earlier alternative — no depth change.
        continue;
      }

      // depth here is the parent depth of the tag we just opened.
      // Direct children of the root have parent-depth == 1.
      if (depth === 1 && openingName === elementName) {
        const contentStart = token.index + token[0].length;
        closingTagRe.lastIndex = contentStart;
        const closing = closingTagRe.exec(xml);
        if (!closing) {
          return null;
        }
        const rawContent = xml.slice(contentStart, closing.index);
        // If the entire body is a single CDATA section, return its payload; otherwise
        // return the text as-is. Lazy `[\s\S]*?` correctly stops at `]]>`.
        const cdata = rawContent.match(/^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/);
        return (cdata ? cdata[1] : rawContent).trim();
      }
      depth++;
    }
    return null;
  }
}

/** Escape regex metacharacters so user-supplied strings can be interpolated safely. */
function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
