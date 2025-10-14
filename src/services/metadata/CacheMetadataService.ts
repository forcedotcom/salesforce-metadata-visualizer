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
 * Metadata service that reads from .sfdx/tools/soqlMetadata/ cache
 * This is the fastest option and works offline
 */
export class CacheMetadataService implements IMetadataService {
  private cacheDir: vscode.Uri | undefined;

  constructor(private context: vscode.ExtensionContext) {
    this.setupCacheDirectory();
  }

  private setupCacheDirectory() {
    if (vscode.workspace.workspaceFolders?.[0]) {
      const workspaceRoot = vscode.workspace.workspaceFolders[0].uri;
      this.cacheDir = vscode.Uri.joinPath(
        workspaceRoot,
        '.sfdx',
        'tools',
        'soqlMetadata'
      );
    }
  }

  getBackendType(): MetadataBackendType {
    return MetadataBackendType.CACHE;
  }

  async isAvailable(): Promise<boolean> {
    if (!this.cacheDir) {
      return false;
    }

    try {
      await vscode.workspace.fs.stat(this.cacheDir);
      return true;
    } catch {
      return false;
    }
  }

  async getFieldTypes(): Promise<FieldTypeInfo[]> {
    // Return hardcoded list (as field types don't change - if needed an appropriate query can 
    // be used to fetch the information from the org)
    return this.getDefaultFieldTypes();
  }

  async getCustomObjects(options?: MetadataQueryOptions): Promise<CustomObjectInfo[]> {
    if (!this.cacheDir) {
      return [];
    }

    try {
      const customObjectsDir = vscode.Uri.joinPath(this.cacheDir, 'customObjects');
      const files = await vscode.workspace.fs.readDirectory(customObjectsDir);
      
      const objects: CustomObjectInfo[] = [];

      for (const [fileName, fileType] of files) {
        if (fileType === vscode.FileType.File && fileName.endsWith('.json')) {
          try {
            const fileUri = vscode.Uri.joinPath(customObjectsDir, fileName);
            const content = await vscode.workspace.fs.readFile(fileUri);
            const data = JSON.parse(content.toString());
            
            objects.push({
              fullName: data.name || fileName.replace('.json', ''),
              label: data.label || data.name || fileName.replace('.json', ''),
              pluralLabel: data.pluralLabel || data.label || data.name,
              fields: this.parseFields(data.fields)
            });
          } catch (error) {
            console.warn(`Failed to parse ${fileName}:`, error);
          }
        }
      }

      return objects;
    } catch {
      return [];
    }
  }

  async getStandardObjects(options?: MetadataQueryOptions): Promise<StandardObjectInfo[]> {
    if (!this.cacheDir) {
      return [];
    }

    try {
      const standardObjectsDir = vscode.Uri.joinPath(this.cacheDir, 'standardObjects');
      const files = await vscode.workspace.fs.readDirectory(standardObjectsDir);
      
      const objects: StandardObjectInfo[] = [];

      for (const [fileName, fileType] of files) {
        if (fileType === vscode.FileType.File && fileName.endsWith('.json')) {
          try {
            const fileUri = vscode.Uri.joinPath(standardObjectsDir, fileName);
            const content = await vscode.workspace.fs.readFile(fileUri);
            const data = JSON.parse(content.toString());
            
            objects.push({
              fullName: data.name || fileName.replace('.json', ''),
              label: data.label || data.name,
              pluralLabel: data.pluralLabel || data.label,
              isCustomizable: true, // Assume true from cache
              fields: this.parseFields(data.fields)
            });
          } catch (error) {
            console.warn(`Failed to parse ${fileName}:`, error);
          }
        }
      }

      return objects;
    } catch {
      return [];
    }
  }

  async getObjectFields(objectName: string, options?: MetadataQueryOptions): Promise<FieldInfo[]> {
    if (!this.cacheDir) {
      return [];
    }

    try {
      // Try custom objects first
      let fileUri = vscode.Uri.joinPath(this.cacheDir, 'customObjects', `${objectName}.json`);
      
      try {
        const content = await vscode.workspace.fs.readFile(fileUri);
        const data = JSON.parse(content.toString());
        return this.parseFields(data.fields);
      } catch {
        // Try standard objects
        fileUri = vscode.Uri.joinPath(this.cacheDir, 'standardObjects', `${objectName}.json`);
        const content = await vscode.workspace.fs.readFile(fileUri);
        const data = JSON.parse(content.toString());
        return this.parseFields(data.fields);
      }
    } catch {
      return [];
    }
  }

  async getPicklistValues(objectName: string, fieldName: string, options?: MetadataQueryOptions): Promise<PicklistValue[]> {
    const fields = await this.getObjectFields(objectName);
    const field = fields.find(f => f.fullName === fieldName);
    return field?.picklistValues || [];
  }

  async query<T = any>(soql: string): Promise<QueryResult<T>> {
    // Cache doesn't support queries
    throw new Error('Query not supported by cache backend');
  }

  async getOrgInfo(): Promise<OrgInfo> {
    // Cache doesn't have org info
    throw new Error('Org info not available from cache');
  }

  // Helper methods

  private parseFields(fields: any[] | undefined): FieldInfo[] {
    if (!fields || !Array.isArray(fields)) {
      return [];
    }

    return fields.map(field => ({
      fullName: field.name || field.fullName,
      label: field.label || field.name,
      type: field.type,
      length: field.length,
      precision: field.precision,
      scale: field.scale,
      required: !field.nillable,
      unique: field.unique || false,
      externalId: field.externalId || false,
      picklistValues: field.picklistValues?.map((pv: any) => ({
        value: pv.value,
        label: pv.label,
        isActive: pv.active !== false,
        isDefault: pv.defaultValue || false
      })),
      referenceTo: field.referenceTo,
      relationshipName: field.relationshipName
    }));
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

