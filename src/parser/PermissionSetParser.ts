import { XMLParser } from 'fast-xml-parser';
import * as fs from 'fs';
import * as path from 'path';

export interface FlowAccess {
  enabled: boolean;
  flow: string;
}

export interface ObjectPermission {
  object: string;
  allowCreate: boolean;
  allowDelete: boolean;
  allowEdit: boolean;
  allowRead: boolean;
  modifyAllRecords: boolean;
  viewAllRecords: boolean;
}

export interface FieldPermission {
  field: string;
  editable: boolean;
  readable: boolean;
  objectName?: string;  // Extracted from field name (e.g., "Candidate__c" from "Candidate__c.First_Name__c")
  fieldName?: string;   // Extracted field name (e.g., "First_Name__c")
}

export interface UserPermission {
  name: string;
  enabled: boolean;
}

export interface PermissionSet {
  name: string;
  label: string;
  description?: string;
  license?: string;
  filePath: string;
  flowAccesses: FlowAccess[];
  objectPermissions: ObjectPermission[];
  fieldPermissions: FieldPermission[];
  userPermissions: UserPermission[];
  hasFlowPermissions: boolean;
  hasObjectPermissions: boolean;
  hasFieldPermissions: boolean;
  hasUserPermissions: boolean;
}

export class PermissionSetParser {
  private parser: XMLParser;

  constructor() {
    this.parser = new XMLParser({
      ignoreAttributes: false,
      attributeNamePrefix: '@_',
      textNodeName: '#text',
      parseTagValue: false,
      trimValues: true
    });
  }

  /**
   * Extract permission set name from filename
   * e.g., "Recruitment_Screening_Flow_Execute.permissionset-meta.xml" -> "Recruitment_Screening_Flow_Execute"
   */
  private extractPermissionSetName(filePath: string): string {
    const fileName = path.basename(filePath);
    return fileName.replace('.permissionset-meta.xml', '');
  }

  /**
   * Parse boolean value from XML (handles both string and boolean)
   */
  private parseBoolean(value: any): boolean {
    if (typeof value === 'boolean') {
      return value;
    }
    if (typeof value === 'string') {
      return value.toLowerCase() === 'true';
    }
    return false;
  }

  /**
   * Parse a single .permissionset-meta.xml file
   */
  public parsePermissionSetFile(filePath: string): PermissionSet | null {
    try {
      const content = fs.readFileSync(filePath, 'utf-8');
      const parsed = this.parser.parse(content);

      if (!parsed.PermissionSet) {
        console.warn(`No PermissionSet found in ${filePath}`);
        return null;
      }

      const permSet = parsed.PermissionSet;
      const name = this.extractPermissionSetName(filePath);

      // Parse Flow Accesses
      const flowAccesses: FlowAccess[] = [];
      if (permSet.flowAccesses) {
        const flowArray = Array.isArray(permSet.flowAccesses) 
          ? permSet.flowAccesses 
          : [permSet.flowAccesses];
        
        flowArray.forEach((flow: any) => {
          flowAccesses.push({
            enabled: this.parseBoolean(flow.enabled),
            flow: flow.flow || ''
          });
        });
      }

      // Parse Object Permissions
      const objectPermissions: ObjectPermission[] = [];
      if (permSet.objectPermissions) {
        const objArray = Array.isArray(permSet.objectPermissions)
          ? permSet.objectPermissions
          : [permSet.objectPermissions];
        
        objArray.forEach((obj: any) => {
          objectPermissions.push({
            object: obj.object || '',
            allowCreate: this.parseBoolean(obj.allowCreate),
            allowDelete: this.parseBoolean(obj.allowDelete),
            allowEdit: this.parseBoolean(obj.allowEdit),
            allowRead: this.parseBoolean(obj.allowRead),
            modifyAllRecords: this.parseBoolean(obj.modifyAllRecords),
            viewAllRecords: this.parseBoolean(obj.viewAllRecords)
          });
        });
      }

      // Parse Field Permissions
      const fieldPermissions: FieldPermission[] = [];
      if (permSet.fieldPermissions) {
        const fieldArray = Array.isArray(permSet.fieldPermissions)
          ? permSet.fieldPermissions
          : [permSet.fieldPermissions];
        
        fieldArray.forEach((field: any) => {
          const fullFieldName = field.field || '';
          const parts = fullFieldName.split('.');
          
          fieldPermissions.push({
            field: fullFieldName,
            editable: this.parseBoolean(field.editable),
            readable: this.parseBoolean(field.readable),
            objectName: parts.length > 1 ? parts[0] : undefined,
            fieldName: parts.length > 1 ? parts[1] : fullFieldName
          });
        });
      }

      // Parse User Permissions
      const userPermissions: UserPermission[] = [];
      if (permSet.userPermissions) {
        const userArray = Array.isArray(permSet.userPermissions)
          ? permSet.userPermissions
          : [permSet.userPermissions];
        
        userArray.forEach((user: any) => {
          userPermissions.push({
            name: user.name || '',
            enabled: this.parseBoolean(user.enabled)
          });
        });
      }

      return {
        name,
        label: permSet.label || name,
        description: permSet.description,
        license: permSet.license,
        filePath,
        flowAccesses,
        objectPermissions,
        fieldPermissions,
        userPermissions,
        hasFlowPermissions: flowAccesses.length > 0,
        hasObjectPermissions: objectPermissions.length > 0,
        hasFieldPermissions: fieldPermissions.length > 0,
        hasUserPermissions: userPermissions.length > 0
      };
    } catch (error) {
      console.error(`Error parsing ${filePath}:`, error);
      return null;
    }
  }

  /**
   * Parse multiple permission set files
   */
  public parsePermissionSets(filePaths: string[]): PermissionSet[] {
    const permissionSets: PermissionSet[] = [];

    for (const filePath of filePaths) {
      const permSet = this.parsePermissionSetFile(filePath);
      if (permSet) {
        permissionSets.push(permSet);
      }
    }

    return permissionSets;
  }

  /**
   * Group field permissions by object
   */
  public groupFieldPermissionsByObject(permSet: PermissionSet): Map<string, FieldPermission[]> {
    const grouped = new Map<string, FieldPermission[]>();
    
    permSet.fieldPermissions.forEach(field => {
      const objectName = field.objectName || 'Unknown';
      if (!grouped.has(objectName)) {
        grouped.set(objectName, []);
      }
      grouped.get(objectName)!.push(field);
    });

    return grouped;
  }
}

