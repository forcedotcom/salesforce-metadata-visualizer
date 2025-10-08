import { PermissionSet } from '../parser/PermissionSetParser';
/**
 * Permission Set Panel - Generates Permission Set visualizations
 * This class is responsible for generating permission set-specific HTML content
 * with the same modern styling as ERD panels
 */
export declare class PermissionSetPanel {
    constructor();
    /**
     * Generate Permission Set view HTML
     * @param permSet The permission set to visualize
     * @param filePath The file path for saving edits
     * @returns HTML string for the permission set visualization
     */
    generatePermissionSetView(permSet: PermissionSet, filePath?: string): string;
    /**
     * Generate permission icon based on access level
     */
    private getPermissionIcon;
    /**
     * Generate access level badge
     */
    private getAccessBadge;
    /**
     * Generate Object Permissions section
     */
    private generateObjectPermissionsSection;
    /**
     * Generate Field Permissions section (grouped by object)
     */
    private generateFieldPermissionsSection;
    /**
     * Generate Flow Accesses section
     */
    private generateFlowAccessesSection;
    /**
     * Generate User Permissions section
     */
    private generateUserPermissionsSection;
    /**
     * Generate complete HTML with modern styling and edit controls
     */
    private generateHTML;
}
//# sourceMappingURL=PermissionSetPanel.d.ts.map