import { SalesforceObject } from '../parser/ObjectParser';
export declare class DiagramGenerator {
    /**
     * Generate Mermaid Class diagram from Salesforce objects (user-friendly view)
     * @param objects All parsed Salesforce objects
     * @param highlightedObject The object currently being viewed (to highlight)
     */
    generateMermaidClassDiagram(objects: SalesforceObject[], highlightedObject?: string): string;
    /**
     * Simplify field types for better readability
     */
    private getSimplifiedType;
    /**
     * Generate Mermaid ERD diagram from Salesforce objects
     * @param objects All parsed Salesforce objects
     * @param highlightedObject The object currently being viewed (to highlight)
     */
    generateMermaidERD(objects: SalesforceObject[], highlightedObject?: string): string;
    /**
     * Collect all relationships from all objects
     */
    private getAllRelationships;
    /**
     * Sanitize object names for Mermaid (keep __c, only remove truly invalid chars)
     */
    private sanitizeForMermaid;
    /**
     * Generate HTML with Mermaid diagram and styling for highlighted object
     */
    generateHTML(mermaidCode: string, objects: SalesforceObject[], highlightedObject?: string): string;
}
//# sourceMappingURL=DiagramGenerator.d.ts.map