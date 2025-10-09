/**
 * FlexiPage Template Definitions
 *
 * Defines the structure, regions, form factors, and layout proportions
 * for various Salesforce FlexiPage templates.
 */
export type FormFactor = 'Small' | 'Medium' | 'Large';
export type RegionType = 'Region' | 'Facet';
export interface TemplateRegion {
    name: string;
    type: RegionType;
    width?: string;
    flexGrow?: number;
    order?: number;
    description?: string;
}
export interface FormFactorLayout {
    formFactor: FormFactor;
    regions: TemplateRegion[];
    containerType: 'single' | 'two-column' | 'three-column' | 'stacked' | 'sidebar';
    mainColumnWidth?: string;
    sidebarWidth?: string;
    description?: string;
}
export interface FlexipageTemplate {
    name: string;
    label: string;
    description: string;
    type: 'AppPage' | 'RecordPage' | 'HomePage' | 'CommAppPage' | 'UtilityBar';
    layouts: FormFactorLayout[];
    availableRegions: string[];
}
/**
 * Common FlexiPage Template Definitions
 */
export declare const FLEXIPAGE_TEMPLATES: Record<string, FlexipageTemplate>;
/**
 * Get template by name
 */
export declare function getFlexipageTemplate(templateName: string): FlexipageTemplate | undefined;
/**
 * Get all available template names
 */
export declare function getAllTemplateNames(): string[];
/**
 * Get templates by type
 */
export declare function getTemplatesByType(type: FlexipageTemplate['type']): FlexipageTemplate[];
//# sourceMappingURL=FlexipageTemplateDefinitions.d.ts.map