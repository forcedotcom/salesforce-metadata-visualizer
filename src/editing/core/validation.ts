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
export function validationSuccess(): ValidationResult {
  return {
    valid: true,
    errors: []
  };
}

/**
 * Create a failed validation result
 */
export function validationError(field: string, message: string, severity: 'error' | 'warning' = 'error'): ValidationResult {
  return {
    valid: false,
    errors: [{ field, message, severity }]
  };
}

/**
 * Combine multiple validation results
 */
export function combineValidation(...results: ValidationResult[]): ValidationResult {
  const errors: ValidationError[] = [];
  for (const result of results) {
    errors.push(...result.errors);
  }
  return {
    valid: errors.filter(e => e.severity === 'error').length === 0,
    errors
  };
}

/**
 * Common validation patterns
 */
export class ValidationPatterns {
  /**
   * Validate Salesforce API name (custom field)
   * Must start with letter, contain only alphanumeric and underscore, end with __c
   */
  static readonly API_NAME = /^[A-Za-z][A-Za-z0-9_]*__c$/;

  /**
   * Validate label (any non-empty string)
   */
  static readonly LABEL = /^.+$/;

  /**
   * Validate numeric values
   */
  static readonly NUMERIC = /^\d+$/;

  /**
   * Validate that a string is a valid API name
   */
  static validateApiName(name: string): ValidationResult {
    if (!name) {
      return validationError('fullName', 'Field name is required');
    }
    if (!this.API_NAME.test(name)) {
      return validationError(
        'fullName',
        'Field name must start with a letter, contain only letters, numbers, and underscores, and end with __c'
      );
    }
    return validationSuccess();
  }

  /**
   * Validate that a label is present
   */
  static validateLabel(label?: string): ValidationResult {
    if (!label || !label.trim()) {
      return validationError('label', 'Field label is required');
    }
    return validationSuccess();
  }

  /**
   * Validate field length
   */
  static validateLength(length: number | undefined, fieldType: string): ValidationResult {
    if (fieldType === 'Text' || fieldType === 'LongTextArea') {
      if (!length || length <= 0) {
        return validationError('length', 'Length must be greater than 0');
      }
      if (fieldType === 'Text' && length > 255) {
        return validationError('length', 'Text field length cannot exceed 255');
      }
      if (fieldType === 'LongTextArea' && length > 131072) {
        return validationError('length', 'Long Text Area length cannot exceed 131,072');
      }
    }
    return validationSuccess();
  }

  /**
   * Validate precision and scale for numeric fields
   */
  static validatePrecisionScale(precision?: number, scale?: number, fieldType?: string): ValidationResult {
    if (fieldType === 'Number' || fieldType === 'Currency' || fieldType === 'Percent') {
      if (!precision || precision <= 0) {
        return validationError('precision', 'Precision is required for numeric fields');
      }
      if (precision > 18) {
        return validationError('precision', 'Precision cannot exceed 18');
      }
      if (scale !== undefined && (scale < 0 || scale > precision)) {
        return validationError('scale', 'Scale must be between 0 and precision');
      }
    }
    return validationSuccess();
  }

  /**
   * Validate relationship fields
   */
  static validateRelationship(referenceTo?: string, fieldType?: string): ValidationResult {
    if (fieldType === 'MasterDetail' || fieldType === 'Lookup') {
      if (!referenceTo || !referenceTo.trim()) {
        return validationError('referenceTo', `${fieldType} fields must reference another object`);
      }
    }
    return validationSuccess();
  }
}


