import { XMLParser } from 'fast-xml-parser';
import * as fs from 'fs';
import * as path from 'path';

export interface PicklistValue {
  fullName: string;
  label?: string;
  default: boolean;
}

export interface SalesforceField {
  fullName: string;
  label?: string;
  type: string;
  referenceTo?: string;
  relationshipName?: string;
  relationshipLabel?: string;
  required?: boolean;
  description?: string;
  length?: number;
  precision?: number;
  scale?: number;
  externalId?: boolean;
  unique?: boolean;
  picklistValues?: PicklistValue[];  // For Picklist and MultiselectPicklist types
}

export interface SalesforceObject {
  name: string;
  label?: string;
  pluralLabel?: string;
  filePath: string;
  fields: SalesforceField[];
  relationships: SalesforceRelationship[];
}

export interface SalesforceRelationship {
  fromObject: string;
  toObject: string;
  fieldName: string;
  type: 'MasterDetail' | 'Lookup';
  relationshipName?: string;
}

export class ObjectParser {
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
   * Extract object name from filename
   * e.g., "Application__c.object-meta.xml" -> "Application__c"
   */
  private extractObjectName(filePath: string): string {
    const fileName = path.basename(filePath);
    return fileName.replace('.object-meta.xml', '');
  }

  /**
   * Parse a single .object-meta.xml file
   */
  public parseObjectFile(filePath: string): SalesforceObject | null {
    try {
      const content = fs.readFileSync(filePath, 'utf-8');
      const parsed = this.parser.parse(content);

      if (!parsed.CustomObject) {
        console.warn(`No CustomObject found in ${filePath}`);
        return null;
      }

      const customObject = parsed.CustomObject;
      const objectName = this.extractObjectName(filePath);
      const fields: SalesforceField[] = [];
      const relationships: SalesforceRelationship[] = [];

      // Parse fields
      let fieldArray = customObject.fields;
      if (fieldArray) {
        // Normalize to array if single field
        if (!Array.isArray(fieldArray)) {
          fieldArray = [fieldArray];
        }

        fieldArray.forEach((field: any) => {
          const fieldInfo: SalesforceField = {
            fullName: field.fullName || '',
            label: field.label,
            type: field.type || '',
            referenceTo: field.referenceTo,
            relationshipName: field.relationshipName,
            relationshipLabel: field.relationshipLabel,
            required: field.required === 'true' || field.required === true,
            description: field.description,
            length: field.length ? parseInt(field.length) : undefined,
            precision: field.precision ? parseInt(field.precision) : undefined,
            scale: field.scale ? parseInt(field.scale) : undefined,
            externalId: field.externalId === 'true' || field.externalId === true,
            unique: field.unique === 'true' || field.unique === true
          };

          fields.push(fieldInfo);

          // If this field references another object, it's a relationship
          if (field.referenceTo && (field.type === 'MasterDetail' || field.type === 'Lookup')) {
            relationships.push({
              fromObject: objectName,
              toObject: field.referenceTo,
              fieldName: field.fullName,
              type: field.type as 'MasterDetail' | 'Lookup',
              relationshipName: field.relationshipName
            });
          }
        });
      }

      return {
        name: objectName,
        label: customObject.label,
        pluralLabel: customObject.pluralLabel,
        filePath,
        fields,
        relationships
      };
    } catch (error) {
      console.error(`Error parsing ${filePath}:`, error);
      return null;
    }
  }

  /**
   * Parse multiple object files
   */
  public parseObjects(filePaths: string[]): SalesforceObject[] {
    const objects: SalesforceObject[] = [];

    for (const filePath of filePaths) {
      const obj = this.parseObjectFile(filePath);
      if (obj) {
        objects.push(obj);
      }
    }

    return objects;
  }
}

