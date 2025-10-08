/**
 * Validation error
 */
export interface ValidationError {
    field: string;
    message: string;
    severity: 'error' | 'warning';
}
/**
 * Validation result
 */
export interface ValidationResult {
    valid: boolean;
    errors: ValidationError[];
}
/**
 * Create a successful validation result
 */
export declare function validationSuccess(): ValidationResult;
/**
 * Create a failed validation result
 */
export declare function validationError(field: string, message: string, severity?: 'error' | 'warning'): ValidationResult;
/**
 * Combine multiple validation results
 */
export declare function combineValidation(...results: ValidationResult[]): ValidationResult;
/**
 * Common validation patterns
 */
export declare class ValidationPatterns {
    /**
     * Validate Salesforce API name (custom field)
     * Must start with letter, contain only alphanumeric and underscore, end with __c
     */
    static readonly API_NAME: RegExp;
    /**
     * Validate label (any non-empty string)
     */
    static readonly LABEL: RegExp;
    /**
     * Validate numeric values
     */
    static readonly NUMERIC: RegExp;
    /**
     * Validate that a string is a valid API name
     */
    static validateApiName(name: string): ValidationResult;
    /**
     * Validate that a label is present
     */
    static validateLabel(label?: string): ValidationResult;
    /**
     * Validate field length
     */
    static validateLength(length: number | undefined, fieldType: string): ValidationResult;
    /**
     * Validate precision and scale for numeric fields
     */
    static validatePrecisionScale(precision?: number, scale?: number, fieldType?: string): ValidationResult;
    /**
     * Validate relationship fields
     */
    static validateRelationship(referenceTo?: string, fieldType?: string): ValidationResult;
}
//# sourceMappingURL=validation.d.ts.map