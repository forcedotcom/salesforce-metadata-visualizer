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
    objectName?: string;
    fieldName?: string;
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
export declare class PermissionSetParser {
    private parser;
    constructor();
    /**
     * Extract permission set name from filename
     * e.g., "Recruitment_Screening_Flow_Execute.permissionset-meta.xml" -> "Recruitment_Screening_Flow_Execute"
     */
    private extractPermissionSetName;
    /**
     * Parse boolean value from XML (handles both string and boolean)
     */
    private parseBoolean;
    /**
     * Parse a single .permissionset-meta.xml file
     */
    parsePermissionSetFile(filePath: string): PermissionSet | null;
    /**
     * Parse multiple permission set files
     */
    parsePermissionSets(filePaths: string[]): PermissionSet[];
    /**
     * Group field permissions by object
     */
    groupFieldPermissionsByObject(permSet: PermissionSet): Map<string, FieldPermission[]>;
}
//# sourceMappingURL=PermissionSetParser.d.ts.map