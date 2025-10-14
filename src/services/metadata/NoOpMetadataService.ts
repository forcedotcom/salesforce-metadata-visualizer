import {
  IMetadataService,
  MetadataBackendType,
  FieldTypeInfo,
  PicklistValue,
  CustomObjectInfo,
  StandardObjectInfo,
  FieldInfo,
  QueryResult,
  OrgInfo,
  MetadataQueryOptions
} from '../../sdk/services/IMetadataService';

/**
 * No-op service for when no metadata source is available
 * Returns empty results gracefully
 */
export class NoOpMetadataService implements IMetadataService {
  getBackendType(): MetadataBackendType {
    return MetadataBackendType.NOOP;
  }

  async isAvailable(): Promise<boolean> {
    return false;
  }

  async getFieldTypes(): Promise<FieldTypeInfo[]> {
    return this.getDefaultFieldTypes();
  }

  async getCustomObjects(options?: MetadataQueryOptions): Promise<CustomObjectInfo[]> {
    return [];
  }

  async getStandardObjects(options?: MetadataQueryOptions): Promise<StandardObjectInfo[]> {
    return [];
  }

  async getObjectFields(objectName: string, options?: MetadataQueryOptions): Promise<FieldInfo[]> {
    return [];
  }

  async getPicklistValues(objectName: string, fieldName: string, options?: MetadataQueryOptions): Promise<PicklistValue[]> {
    return [];
  }

  async query<T = any>(soql: string): Promise<QueryResult<T>> {
    return {
      done: true,
      totalSize: 0,
      records: []
    };
  }

  async getOrgInfo(): Promise<OrgInfo> {
    throw new Error('No Salesforce connection available');
  }

  private getDefaultFieldTypes(): FieldTypeInfo[] {
    return [
      { name: 'Text', label: 'Text', category: 'standard' },
      { name: 'Number', label: 'Number', category: 'standard' },
      { name: 'Checkbox', label: 'Checkbox', category: 'standard' },
      { name: 'Date', label: 'Date', category: 'standard' },
      { name: 'Picklist', label: 'Picklist', category: 'standard' },
      { name: 'Lookup', label: 'Lookup', category: 'relationship' }
    ];
  }
}

