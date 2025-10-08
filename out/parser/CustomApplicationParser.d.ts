export interface AppTab {
    name: string;
    displayName: string;
    isStandard: boolean;
    objectName?: string;
}
export interface CustomApplication {
    label: string;
    description?: string;
    tabs: AppTab[];
    filePath: string;
}
export declare class CustomApplicationParser {
    private parser;
    private objectParser;
    constructor();
    /**
     * Parse a .app-meta.xml file
     */
    parseApplicationFile(filePath: string): Promise<CustomApplication | null>;
    /**
     * Process a single tab to get its display name
     */
    private processTab;
    /**
     * Format standard tab name (e.g., "home" -> "Home")
     */
    private formatStandardTabName;
    /**
     * Format object tab name as fallback (e.g., "Expense_Submission__c" -> "Expense Submissions")
     */
    private formatObjectTabName;
    /**
     * Get plural label from object metadata
     */
    private getObjectPluralLabel;
}
//# sourceMappingURL=CustomApplicationParser.d.ts.map