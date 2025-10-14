import * as vscode from 'vscode';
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
 * Metadata service that uses salesforcedx-vscode-core extension
 * Fetches directly from org via Connection API
 */
export class CoreExtensionMetadataService implements IMetadataService {
  private connection: any;

  constructor(
    private coreExtensionApi: any,
    private context: vscode.ExtensionContext
  ) {}

  getBackendType(): MetadataBackendType {
    return MetadataBackendType.CORE_EXTENSION;
  }

  async isAvailable(): Promise<boolean> {
    try {
      const workspaceContext = this.coreExtensionApi.services.WorkspaceContext.getInstance();
      this.connection = await workspaceContext.getConnection();
      return !!this.connection;
    } catch {
      return false;
    }
  }

  async getFieldTypes(): Promise<FieldTypeInfo[]> {
    return this.getDefaultFieldTypes();
  }

  async getCustomObjects(options?: MetadataQueryOptions): Promise<CustomObjectInfo[]> {
    await this.ensureConnection();

    const query = `
      SELECT QualifiedApiName, Label, PluralLabel, Description 
      FROM EntityDefinition 
      WHERE IsCustomizable = true 
      AND QualifiedApiName LIKE '%__c'
      ORDER BY QualifiedApiName
      LIMIT 500
    `;
    
    const result = await this.connection.tooling.query(query);
    
    // Additional filter to ensure ONLY objects ending with exactly '__c'
    return result.records
      .filter((record: any) => record.QualifiedApiName && record.QualifiedApiName.endsWith('__c'))
      .map((record: any) => ({
        fullName: record.QualifiedApiName,
        label: record.Label,
        pluralLabel: record.PluralLabel || record.Label
      }));
  }

  async getStandardObjects(options?: MetadataQueryOptions): Promise<StandardObjectInfo[]> {
    await this.ensureConnection();

    const query = `
      SELECT QualifiedApiName, Label, PluralLabel, IsCustomizable
      FROM EntityDefinition 
      WHERE IsCustomizable = true 
      AND QualifiedApiName NOT LIKE '%__c'
      ORDER BY QualifiedApiName
      LIMIT 500
    `;
    
    const result = await this.connection.tooling.query(query);
    
    return result.records.map((record: any) => ({
      fullName: record.QualifiedApiName,
      label: record.Label,
      pluralLabel: record.PluralLabel || record.Label,
      isCustomizable: record.IsCustomizable
    }));
  }

  async getObjectFields(objectName: string, options?: MetadataQueryOptions): Promise<FieldInfo[]> {
    await this.ensureConnection();

    const describe = await this.connection.sobject(objectName).describe();
    
    return describe.fields.map((field: any) => ({
      fullName: field.name,
      label: field.label,
      type: field.type,
      length: field.length,
      precision: field.precision,
      scale: field.scale,
      required: !field.nillable,
      unique: field.unique,
      externalId: field.externalId,
      picklistValues: field.picklistValues?.map((pv: any) => ({
        value: pv.value,
        label: pv.label,
        isActive: pv.active,
        isDefault: pv.defaultValue
      })),
      referenceTo: field.referenceTo,
      relationshipName: field.relationshipName
    }));
  }

  async getPicklistValues(objectName: string, fieldName: string, options?: MetadataQueryOptions): Promise<PicklistValue[]> {
    await this.ensureConnection();

    const describe = await this.connection.sobject(objectName).describe();
    const field = describe.fields.find((f: any) => f.name === fieldName);
    
    if (!field || !field.picklistValues) {
      return [];
    }

    return field.picklistValues.map((pv: any) => ({
      value: pv.value,
      label: pv.label,
      isActive: pv.active,
      isDefault: pv.defaultValue
    }));
  }

  async query<T = any>(soql: string): Promise<QueryResult<T>> {
    await this.ensureConnection();

    const result = await this.connection.query(soql);
    
    return {
      done: result.done,
      totalSize: result.totalSize,
      records: result.records
    };
  }

  async getOrgInfo(): Promise<OrgInfo> {
    await this.ensureConnection();

    const authInfo = this.connection.getAuthInfoFields();
    return {
      orgId: authInfo.orgId,
      username: authInfo.username || this.connection.getUsername(),
      instanceUrl: authInfo.instanceUrl || this.connection.instanceUrl,
      apiVersion: this.connection.version
    };
  }

  private async ensureConnection() {
    if (!this.connection) {
      const workspaceContext = this.coreExtensionApi.services.WorkspaceContext.getInstance();
      this.connection = await workspaceContext.getConnection();
      
      if (!this.connection) {
        throw new Error('No Salesforce connection available');
      }
    }
  }

  private getDefaultFieldTypes(): FieldTypeInfo[] {
    return [
      { name: 'Text', label: 'Text', category: 'standard' },
      { name: 'TextArea', label: 'Text Area', category: 'standard' },
      { name: 'LongTextArea', label: 'Text Area (Long)', category: 'standard' },
      { name: 'RichTextArea', label: 'Text Area (Rich)', category: 'standard' },
      { name: 'Number', label: 'Number', category: 'standard' },
      { name: 'Currency', label: 'Currency', category: 'standard' },
      { name: 'Percent', label: 'Percent', category: 'standard' },
      { name: 'Checkbox', label: 'Checkbox', category: 'standard' },
      { name: 'Date', label: 'Date', category: 'standard' },
      { name: 'DateTime', label: 'Date/Time', category: 'standard' },
      { name: 'Time', label: 'Time', category: 'standard' },
      { name: 'Email', label: 'Email', category: 'standard' },
      { name: 'Phone', label: 'Phone', category: 'standard' },
      { name: 'Url', label: 'URL', category: 'standard' },
      { name: 'Picklist', label: 'Picklist', category: 'standard' },
      { name: 'MultiselectPicklist', label: 'Picklist (Multi-Select)', category: 'standard' },
      { name: 'Lookup', label: 'Lookup Relationship', category: 'relationship' },
      { name: 'MasterDetail', label: 'Master-Detail Relationship', category: 'relationship' },
      { name: 'ExternalLookup', label: 'External Lookup Relationship', category: 'relationship' }
    ];
  }
}

