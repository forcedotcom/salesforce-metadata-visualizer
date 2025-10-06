import { SalesforceObject } from '../parser/ObjectParser';
/**
 * ERD Panel - Generates ERD (Entity Relationship Diagram) visualizations
 * This class is responsible for generating ERD-specific HTML content
 * and does not manage the webview panel lifecycle
 */
export declare class ERDPanel {
    private readonly _diagramGenerator;
    constructor();
    /**
     * Generate ERD view HTML for Salesforce objects
     * @param objects All Salesforce objects to visualize
     * @param highlightedObject Optional object name to highlight
     * @returns HTML string for the ERD visualization
     */
    generateERDView(objects: SalesforceObject[], highlightedObject?: string): string;
}
//# sourceMappingURL=ERDPanel.d.ts.map