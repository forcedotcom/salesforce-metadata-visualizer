/**
 * FlexiPage Template Manager
 *
 * Manages FlexiPage templates, validation, and layout calculations
 */
import { FlexipageTemplate, FormFactor, FormFactorLayout, TemplateRegion } from './FlexipageTemplateDefinitions';
import { SalesforceFlexipage, FlexipageRegion } from '../parser/FlexipageParser';
export interface ValidationResult {
    isValid: boolean;
    warnings: string[];
    errors: string[];
    template?: FlexipageTemplate;
}
export interface LayoutCalculation {
    formFactor: FormFactor;
    containerType: string;
    regions: Array<{
        region: FlexipageRegion;
        templateRegion?: TemplateRegion;
        width: string;
        order: number;
        flexGrow?: number;
    }>;
}
export declare class FlexipageTemplateManager {
    /**
     * Validate a FlexiPage against its template
     */
    validateFlexipage(flexipage: SalesforceFlexipage): ValidationResult;
    /**
     * Calculate layout for a specific form factor
     */
    calculateLayout(flexipage: SalesforceFlexipage, formFactor?: FormFactor): LayoutCalculation | null;
    /**
     * Get all supported form factors for a FlexiPage
     */
    getSupportedFormFactors(flexipage: SalesforceFlexipage): FormFactor[];
    /**
     * Get template information
     */
    getTemplateInfo(templateName: string): FlexipageTemplate | undefined;
    /**
     * Get layout description for display
     */
    getLayoutDescription(layout: FormFactorLayout): string;
    /**
     * Get form factor label
     */
    private getFormFactorLabel;
    /**
     * Get device icon for form factor
     */
    getFormFactorIcon(formFactor: FormFactor): string;
}
//# sourceMappingURL=FlexipageTemplateManager.d.ts.map