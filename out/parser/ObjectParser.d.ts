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
    picklistValues?: PicklistValue[];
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
export declare class ObjectParser {
    private parser;
    constructor();
    /**
     * Extract object name from filename
     * e.g., "Application__c.object-meta.xml" -> "Application__c"
     */
    private extractObjectName;
    /**
     * Parse picklist values from a .field-meta.xml file
     */
    private parsePicklistValues;
    /**
     * Parse a single .object-meta.xml file
     */
    parseObjectFile(filePath: string): SalesforceObject | null;
    /**
     * Parse multiple object files
     */
    parseObjects(filePaths: string[]): SalesforceObject[];
}
//# sourceMappingURL=ObjectParser.d.ts.map