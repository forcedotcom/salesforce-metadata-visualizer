import { SalesforceFlexipage } from '../parser/FlexipageParser';
export declare class FlexipagePreviewGenerator {
    private templateConfig;
    constructor();
    /**
     * Load template configuration from JSON file
     */
    private loadTemplateConfig;
    /**
     * Get template configuration for a specific template name
     */
    private getTemplateInfo;
    /**
     * Get CSS Grid styles for a specific form factor
     */
    private getGridStyles;
    /**
     * Get the grid area name for a region
     */
    private getGridArea;
    /**
     * Validate regions against template configuration
     */
    private validateRegions;
    generateHTML(flexi: SalesforceFlexipage, fileName: string): string;
    /**
     * Generate regions HTML with template-aware layout using CSS Grid
     */
    private generateRegionsHTML;
    /**
     * Generate HTML for a single component
     */
    private generateComponentHTML;
    /**
     * Generate HTML for an item instance
     */
    private generateItemInstanceHTML;
    /**
     * Generate CSS styles
     */
    private generateStyles;
    /**
     * Generate JavaScript for form factor switching
     */
    private generateScript;
    private escapeHtml;
}
//# sourceMappingURL=FlexipagePreviewGenerator.d.ts.map