export interface FlexipageComponent {
    componentName: string;
    identifier: string;
    componentInstanceProperties: ComponentInstanceProperty[];
    visibility?: FlexipageVisibility;
}
export interface ComponentInstanceProperty {
    name: string;
    type?: string;
    value: string;
}
export interface FlexipageRegion {
    name: string;
    mode?: string;
    type: string;
    itemInstances: ItemInstance[];
    componentInstances: FlexipageComponent[];
}
export interface ItemInstance {
    componentInstance: FlexipageComponent;
    fieldInstance: FieldInstance;
}
export interface FieldInstance {
    fieldInstanceProperties: FieldInstanceProperty[];
    fieldItem: string;
    identifier: string;
}
export interface FieldInstanceProperty {
    name: string;
    value: string;
}
export interface FlexipageMetadata {
    label: string;
    masterLabel: string;
    type: string;
    apiVersion: string;
    template: FlexiPageTemplate;
    sobjectType?: string;
    flexiPageRegions?: FlexipageRegion[];
}
export interface FlexiPageTemplate {
    name: string;
    properties: ComponentInstanceProperty[];
}
export interface SalesforceFlexipage {
    metadata: FlexipageMetadata;
    regions: FlexipageRegion[];
}
export interface FlexipageVisibilityCondition {
    leftValue?: string;
    operator?: string;
    rightValue?: string;
}
export interface FlexipageVisibility {
    conditionLogic?: string;
    conditions: FlexipageVisibilityCondition[];
}
export declare class FlexipageParser {
    /** Check if a file is a Salesforce FlexiPage file */
    isFlexipageFile(filePath: string): boolean;
    /** Parse a Salesforce FlexiPage XML file into a structured model */
    parseFlexipageFile(filePath: string): Promise<SalesforceFlexipage>;
    private parseRegions;
    private parseRegionComponents;
    private parseComponentProperties;
    private extractTextValue;
    private parseTemplate;
    private parseRegionItemInstances;
    private parseFieldInstanceProperties;
    private parseComponentVisibility;
}
//# sourceMappingURL=FlexipageParser.d.ts.map