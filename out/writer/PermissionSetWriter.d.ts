import { PermissionSet } from '../parser/PermissionSetParser';
/**
 * Permission Set Writer - Converts Permission Set data structure back to Salesforce XML format
 */
export declare class PermissionSetWriter {
    /**
     * Generate XML string from PermissionSet data
     * @param permSet The permission set to convert
     * @returns XML string formatted for Salesforce
     */
    generateXML(permSet: PermissionSet): string;
}
//# sourceMappingURL=PermissionSetWriter.d.ts.map