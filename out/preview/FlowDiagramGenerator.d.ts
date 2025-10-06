import { SalesforceFlow } from '../parser/FlowParser';
export declare class FlowDiagramGenerator {
    /**
     * Generate Mermaid flowchart diagram
     */
    generateMermaidDiagram(flow: SalesforceFlow): string;
    /**
     * Generate complete HTML for flow visualization
     */
    generateHTML(flow: SalesforceFlow, flowFileName: string): string;
    /**
     * Sanitize node IDs for Mermaid
     */
    private sanitizeId;
    /**
     * Escape labels for Mermaid
     */
    private escapeLabel;
    /**
     * Escape HTML
     */
    private escapeHtml;
    /**
     * Count elements by type
     */
    private countElementsByType;
    /**
     * Count record operations
     */
    private countRecordOperations;
}
//# sourceMappingURL=FlowDiagramGenerator.d.ts.map