/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import * as path from 'path';
import { MetadataLabelExtractor } from '../MetadataLabelExtractor.js';
import type { IFileSystem, MetadataFileInfo } from '@salesforce/metadata-core-sdk';

function createMockFileSystem(overrides?: Partial<IFileSystem>): jest.Mocked<IFileSystem> {
  return {
    readFile: jest.fn(),
    writeFile: jest.fn(),
    exists: jest.fn().mockResolvedValue(true),
    readDirectory: jest.fn(),
    getMetadata: jest.fn(),
    findFiles: jest.fn(),
    getWorkspaceRoot: jest.fn(),
    normalizePath: jest.fn((p: string) => p),
    separator: '/',
    basename: jest.fn((p: string, ext?: string) => path.basename(p, ext)),
    dirname: jest.fn((p: string) => path.dirname(p)),
    join: jest.fn((...segments: string[]) => path.join(...segments)),
    extname: jest.fn((p: string) => path.extname(p)),
    parse: jest.fn((p: string) => path.parse(p)),
    relative: jest.fn((from: string, to: string) => path.relative(from, to)),
    resolve: jest.fn((...segments: string[]) => path.resolve(...segments)),
    isAbsolute: jest.fn((p: string) => path.isAbsolute(p)),
    ...overrides,
  } as jest.Mocked<IFileSystem>;
}

describe('MetadataLabelExtractor', () => {
  let mockFileSystem: jest.Mocked<IFileSystem>;
  let extractor: MetadataLabelExtractor;

  beforeEach(() => {
    jest.clearAllMocks();
    mockFileSystem = createMockFileSystem();
    extractor = new MetadataLabelExtractor(mockFileSystem);
  });

  describe('CustomObject metadata', () => {
    it('should extract label and pluralLabel from CustomObject', async () => {
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
<CustomObject xmlns="http://soap.sforce.com/2006/04/metadata">
    <label>Governance Event</label>
    <pluralLabel>Governance Events</pluralLabel>
    <nameField>
        <label>Event Name</label>
        <type>Text</type>
    </nameField>
</CustomObject>`;

      mockFileSystem.readFile.mockResolvedValue({
        success: true,
        data: xml,
      });

      const result = await extractor.extract('/path/to/Governance_Event__c.object-meta.xml');

      expect(result).toEqual<MetadataFileInfo>({
        label: 'Governance Event',
        pluralLabel: 'Governance Events',
      });
    });

    it('should handle missing pluralLabel', async () => {
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
<CustomObject xmlns="http://soap.sforce.com/2006/04/metadata">
    <label>Account</label>
    <nameField>
        <label>Account Name</label>
        <type>Text</type>
    </nameField>
</CustomObject>`;

      mockFileSystem.readFile.mockResolvedValue({
        success: true,
        data: xml,
      });

      const result = await extractor.extract('/path/to/Account.object-meta.xml');

      expect(result).toEqual<MetadataFileInfo>({
        label: 'Account',
        pluralLabel: undefined,
      });
    });

    it('should handle CDATA in label', async () => {
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
<CustomObject xmlns="http://soap.sforce.com/2006/04/metadata">
    <label><![CDATA[Special <Characters> & Symbols]]></label>
    <pluralLabel><![CDATA[Special <Items>]]></pluralLabel>
</CustomObject>`;

      mockFileSystem.readFile.mockResolvedValue({
        success: true,
        data: xml,
      });

      const result = await extractor.extract('/path/to/Special__c.object-meta.xml');

      expect(result?.label).toBe('Special <Characters> & Symbols');
      expect(result?.pluralLabel).toBe('Special <Items>');
    });

    it('should return null when label is missing', async () => {
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
<CustomObject xmlns="http://soap.sforce.com/2006/04/metadata">
    <nameField>
        <type>Text</type>
    </nameField>
</CustomObject>`;

      mockFileSystem.readFile.mockResolvedValue({
        success: true,
        data: xml,
      });

      const result = await extractor.extract('/path/to/Custom__c.object-meta.xml');

      expect(result).toBeNull();
    });
  });

  describe('FlexiPage metadata', () => {
    it('should extract label from FlexiPage', async () => {
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
<FlexiPage xmlns="http://soap.sforce.com/2006/04/metadata">
    <label>Account Record Page</label>
    <type>RecordPage</type>
</FlexiPage>`;

      mockFileSystem.readFile.mockResolvedValue({
        success: true,
        data: xml,
      });

      const result = await extractor.extract('/path/to/Account_Record_Page.flexipage-meta.xml');

      expect(result).toEqual<MetadataFileInfo>({
        label: 'Account Record Page',
      });
    });

    it('should return null for FlexiPage without label', async () => {
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
<FlexiPage xmlns="http://soap.sforce.com/2006/04/metadata">
    <type>RecordPage</type>
</FlexiPage>`;

      mockFileSystem.readFile.mockResolvedValue({
        success: true,
        data: xml,
      });

      const result = await extractor.extract('/path/to/Home_Page.flexipage-meta.xml');

      expect(result).toBeNull();
    });
  });

  describe('Error handling', () => {
    it('should return null on file read errors', async () => {
      mockFileSystem.readFile.mockResolvedValue({
        success: false,
        error: new Error('File not found'),
      });

      const result = await extractor.extract('/path/to/Missing__c.object-meta.xml');

      expect(result).toBeNull();
    });

    it('should return null for malformed XML', async () => {
      const xml = '<InvalidXML><unclosed>';

      mockFileSystem.readFile.mockResolvedValue({
        success: true,
        data: xml,
      });

      const result = await extractor.extract('/path/to/Broken__c.object-meta.xml');

      expect(result).toBeNull();
    });

    it('should return null on exceptions during extraction', async () => {
      mockFileSystem.readFile.mockRejectedValue(new Error('Network error'));

      const result = await extractor.extract('/path/to/Error__c.object-meta.xml');

      expect(result).toBeNull();
    });
  });

  describe('Edge cases', () => {
    it('should handle labels with whitespace', async () => {
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
<CustomObject xmlns="http://soap.sforce.com/2006/04/metadata">
    <label>
        Account Object
    </label>
</CustomObject>`;

      mockFileSystem.readFile.mockResolvedValue({
        success: true,
        data: xml,
      });

      const result = await extractor.extract('/path/to/Account.object-meta.xml');

      expect(result?.label).toBe('Account Object');
    });

    it('should handle empty string content', async () => {
      mockFileSystem.readFile.mockResolvedValue({
        success: true,
        data: '',
      });

      const result = await extractor.extract('/path/to/Empty__c.object-meta.xml');

      expect(result).toBeNull();
    });

    it('should handle only pluralLabel without label', async () => {
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
<CustomObject xmlns="http://soap.sforce.com/2006/04/metadata">
    <pluralLabel>Items</pluralLabel>
</CustomObject>`;

      mockFileSystem.readFile.mockResolvedValue({
        success: true,
        data: xml,
      });

      const result = await extractor.extract('/path/to/Item__c.object-meta.xml');

      expect(result).toEqual<MetadataFileInfo>({
        label: undefined,
        pluralLabel: 'Items',
      });
    });
  });

  describe('masterLabel fallback', () => {
    it('falls back to masterLabel when label is missing', async () => {
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
<RecordType xmlns="http://soap.sforce.com/2006/04/metadata">
    <fullName>Business_Account</fullName>
    <masterLabel>Business Account</masterLabel>
    <active>true</active>
</RecordType>`;

      mockFileSystem.readFile.mockResolvedValue({
        success: true,
        data: xml,
      });

      const result = await extractor.extract('/path/to/Business_Account.recordType-meta.xml');

      expect(result).toEqual<MetadataFileInfo>({
        label: 'Business Account',
        pluralLabel: undefined,
      });
    });

    it('prefers label over masterLabel when both exist', async () => {
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
<CustomObject xmlns="http://soap.sforce.com/2006/04/metadata">
    <label>Primary Label</label>
    <masterLabel>Master Label</masterLabel>
</CustomObject>`;

      mockFileSystem.readFile.mockResolvedValue({
        success: true,
        data: xml,
      });

      const result = await extractor.extract('/path/to/Custom__c.object-meta.xml');

      expect(result?.label).toBe('Primary Label');
    });

    it('falls back to masterLabel with CDATA content', async () => {
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
<RecordType xmlns="http://soap.sforce.com/2006/04/metadata">
    <masterLabel><![CDATA[Sales & Marketing]]></masterLabel>
</RecordType>`;

      mockFileSystem.readFile.mockResolvedValue({
        success: true,
        data: xml,
      });

      const result = await extractor.extract('/path/to/Sales.recordType-meta.xml');

      expect(result?.label).toBe('Sales & Marketing');
    });

    it('does not match a nested <label> inside <nameField> when root <label> appears later', async () => {
      // Real-world hazard: Salesforce metadata doesn't guarantee element ordering.
      // A naive `xml.match(/<label>...<\/label>/)` would return "Event Name" because
      // it's the first <label> in document order. We must return the root-level label.
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
<CustomObject xmlns="http://soap.sforce.com/2006/04/metadata">
    <nameField>
        <label>Event Name</label>
        <type>Text</type>
    </nameField>
    <label>Governance Event</label>
    <pluralLabel>Governance Events</pluralLabel>
</CustomObject>`;

      mockFileSystem.readFile.mockResolvedValue({ success: true, data: xml });

      const result = await extractor.extract('/path/to/Governance_Event.object-meta.xml');

      expect(result?.label).toBe('Governance Event');
      expect(result?.pluralLabel).toBe('Governance Events');
    });

    it('preserves ] characters inside CDATA labels (lazy CDATA termination)', async () => {
      // CDATA ends at `]]>`, not at any lone `]`. Old `[^\]]+` truncated this label
      // to "Bracket".
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
<CustomObject xmlns="http://soap.sforce.com/2006/04/metadata">
    <label><![CDATA[Bracket]Label]]></label>
</CustomObject>`;

      mockFileSystem.readFile.mockResolvedValue({ success: true, data: xml });

      const result = await extractor.extract('/path/to/Bracket.object-meta.xml');

      expect(result?.label).toBe('Bracket]Label');
    });

    it('treats element names case-sensitively (no false match on <LABEL>)', async () => {
      // XML element names are case-sensitive. A `<LABEL>` is not a `<label>`.
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
<CustomObject xmlns="http://soap.sforce.com/2006/04/metadata">
    <LABEL>Should Not Match</LABEL>
</CustomObject>`;

      mockFileSystem.readFile.mockResolvedValue({ success: true, data: xml });

      const result = await extractor.extract('/path/to/Case.object-meta.xml');

      expect(result).toBeNull();
    });

    it('does not match a nested <masterLabel> inside a child element', async () => {
      // Same depth-tracking guarantee as for <label>.
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
<RecordType xmlns="http://soap.sforce.com/2006/04/metadata">
    <picklistValues>
        <masterLabel>Nested Should Not Win</masterLabel>
    </picklistValues>
    <masterLabel>Top-Level Master</masterLabel>
</RecordType>`;

      mockFileSystem.readFile.mockResolvedValue({ success: true, data: xml });

      const result = await extractor.extract('/path/to/RT.recordType-meta.xml');

      expect(result?.label).toBe('Top-Level Master');
    });

    it('does not fall back to masterLabel for pluralLabel lookup', async () => {
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
<RecordType xmlns="http://soap.sforce.com/2006/04/metadata">
    <masterLabel>Business Account</masterLabel>
</RecordType>`;

      mockFileSystem.readFile.mockResolvedValue({
        success: true,
        data: xml,
      });

      const result = await extractor.extract('/path/to/Business_Account.recordType-meta.xml');

      expect(result?.pluralLabel).toBeUndefined();
    });
  });
});
