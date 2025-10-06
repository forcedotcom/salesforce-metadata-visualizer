export interface FlowElement {
    name: string;
    label: string;
    type: string;
    locationX?: number;
    locationY?: number;
    connector?: string;
    defaultConnector?: string;
    rules?: FlowRule[];
    fields?: any[];
    inputAssignments?: any[];
    filters?: any[];
    object?: string;
    description?: string;
}
export interface FlowRule {
    name: string;
    label: string;
    connector?: string;
    conditions?: any[];
}
export interface FlowVariable {
    name: string;
    label: string;
    dataType: string;
    isInput: boolean;
    isOutput: boolean;
    isCollection: boolean;
    objectType?: string;
}
export interface FlowChoice {
    name: string;
    choiceText: string;
    dataType: string;
    value: string;
}
export interface FlowMetadata {
    label: string;
    description?: string;
    apiVersion: string;
    processType: string;
    status: string;
}
export interface SalesforceFlow {
    metadata: FlowMetadata;
    elements: FlowElement[];
    variables: FlowVariable[];
    choices: FlowChoice[];
    startElement?: string;
}
export declare class FlowParser {
    /**
     * Check if a file is a Salesforce Flow file
     */
    isFlowFile(filePath: string): boolean;
    /**
     * Preprocess XML to handle HTML content and special characters
     * Wraps problematic content in CDATA sections to prevent parsing errors
     */
    private preprocessFieldText;
    /**
     * Parse a Salesforce Flow XML file
     */
    parseFlowFile(filePath: string): Promise<SalesforceFlow>;
    /**
     * Parse flow variables
     */
    private parseVariables;
    /**
     * Parse flow choices
     */
    private parseChoices;
    /**
     * Parse all flow elements
     */
    private parseElements;
    /**
     * Parse screen fields
     */
    private parseFields;
    /**
     * Extract text value from potentially nested or CDATA-wrapped content
     */
    private extractTextValue;
    /**
     * Parse decision rules
     */
    private parseDecisionRules;
    /**
     * Parse conditions
     */
    private parseConditions;
    /**
     * Parse input assignments
     */
    private parseInputAssignments;
    /**
     * Parse filters
     */
    private parseFilters;
}
//# sourceMappingURL=FlowParser.d.ts.map