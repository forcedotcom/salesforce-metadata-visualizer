/**
 * Metadata Service Interface
 * 
 * This is the contract that plugin developers use to access Salesforce org metadata.
 * Platform manages implementations behind this interface.
 * 
 * @packageDocumentation
 */

/**
 * Options for controlling metadata query behavior
 */
export interface MetadataQueryOptions {
  /**
   * If true, bypasses cache and always fetches fresh data from org
   * Useful when you need the most up-to-date data
   * @default false
   */
  bypassCache?: boolean;
}

/**
 * Result wrapper that includes data source information
 * NOTE: This can be removed in final implementation as it was used as part of demo
 * to show how the metadata is being fetched, but in actual implementation that should not 
 * matter.
 */
export interface MetadataResult<T> {
  /**
   * The actual data returned
   */
  data: T;
  
  /**
   * Where the data came from
   */
  source: 'cache' | 'org' | 'default';
  
  /**
   * Timestamp when data was fetched
   */
  fetchedAt: Date;
}

/**
 * Metadata Service Interface
 * Provides access to Salesforce org metadata through an abstraction layer
 */
export interface IMetadataService {
  /**
   * Get all available field types (Text, Number, Picklist, etc.)
   * Typically returns hardcoded list as these don't change often
   */
  getFieldTypes(): Promise<FieldTypeInfo[]>;

  /**
   * Get picklist values for a specific field
   * @param objectName - API name of object (e.g., 'Account')
   * @param fieldName - API name of field (e.g., 'Industry')
   * @param options - Query options (e.g., bypassCache)
   */
  getPicklistValues(
    objectName: string,
    fieldName: string,
    options?: MetadataQueryOptions
  ): Promise<PicklistValue[]>;

  /**
   * Get picklist values with source information
   * @param objectName - API name of object (e.g., 'Account')
   * @param fieldName - API name of field (e.g., 'Industry')
   * @param options - Query options (e.g., bypassCache)
   */
  getPicklistValuesWithSource?(
    objectName: string,
    fieldName: string,
    options?: MetadataQueryOptions
  ): Promise<MetadataResult<PicklistValue[]>>;

  /**
   * Get all custom objects in the org
   * Returns objects ending with __c
   * @param options - Query options (e.g., bypassCache)
   */
  getCustomObjects(options?: MetadataQueryOptions): Promise<CustomObjectInfo[]>;

  /**
   * Get all standard objects
   * Returns standard Salesforce objects (Account, Contact, etc.)
   * @param options - Query options (e.g., bypassCache)
   */
  getStandardObjects(options?: MetadataQueryOptions): Promise<StandardObjectInfo[]>;

  /**
   * Get field definitions for a specific object
   * @param objectName - API name of object
   * @param options - Query options (e.g., bypassCache)
   */
  getObjectFields(objectName: string, options?: MetadataQueryOptions): Promise<FieldInfo[]>;

  /**
   * Execute SOQL query (for advanced use cases)
   * @param soql - SOQL query string
   */
  query<T = any>(soql: string): Promise<QueryResult<T>>;

  /**
   * Get org information (username, orgId, instance URL)
   */
  getOrgInfo(): Promise<OrgInfo>;

  /**
   * Check if service is available/connected
   * Use this to decide whether to show enhanced features
   */
  isAvailable(): Promise<boolean>;

  /**
   * Get the backend type being used
   * Useful for debugging and optimizing based on backend
   */
  getBackendType(): MetadataBackendType;
}

/**
 * Backend types
 */
export enum MetadataBackendType {
  CACHE = 'cache',                    // Reading from .sfdx/tools/
  CORE_EXTENSION = 'core-extension',  // Using salesforcedx-vscode-core
  COMPOSITE = 'composite',            // Cache + Core Extension
  NOOP = 'noop'                       // Graceful degradation
}

/**
 * Field type information
 */
export interface FieldTypeInfo {
  name: string;           // API name (e.g., 'Text')
  label: string;          // Display label (e.g., 'Text')
  category: 'standard' | 'custom' | 'relationship';
  description?: string;
}

/**
 * Picklist value
 */
export interface PicklistValue {
  value: string;          // API value
  label: string;          // Display label
  isActive: boolean;      // Whether the value is active
  isDefault: boolean;     // Whether this is the default value
}

/**
 * Custom object information
 */
export interface CustomObjectInfo {
  fullName: string;       // API name (e.g., 'MyObject__c')
  label: string;          // Singular label
  pluralLabel: string;    // Plural label
  description?: string;
  fields?: FieldInfo[];   // Optional: fields if fetched
}

/**
 * Standard object information
 */
export interface StandardObjectInfo extends CustomObjectInfo {
  isCustomizable: boolean; // Whether fields can be added
}

/**
 * Field information
 */
export interface FieldInfo {
  fullName: string;        // API name
  label: string;           // Display label
  type: string;            // Field type (Text, Number, etc.)
  length?: number;         // For text fields
  precision?: number;      // For number fields
  scale?: number;          // For number fields
  required: boolean;       // Whether field is required
  unique: boolean;         // Whether field must be unique
  externalId: boolean;     // Whether field is external ID
  picklistValues?: PicklistValue[]; // For picklist fields
  referenceTo?: string[];  // For lookup/master-detail
  relationshipName?: string; // For relationships
}

/**
 * SOQL query result
 */
export interface QueryResult<T = any> {
  done: boolean;
  totalSize: number;
  records: T[];
}

/**
 * Org information
 */
export interface OrgInfo {
  orgId: string;
  username: string;
  instanceUrl: string;
  apiVersion?: string;
}

